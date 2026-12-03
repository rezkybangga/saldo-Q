package handlers

import (
	"database/sql"
	"encoding/base64"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"saldo-q/internal/auth"
	"saldo-q/internal/models"
)

func (a *App) ListGallery(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	contactID := strings.TrimSpace(r.URL.Query().Get("contact_id"))

	query := `
		SELECT g.id, g.title, g.description, g.work_date, g.location,
		       g.contact_id, COALESCE(c.name, ''), g.file_path, g.original_name, g.created_at
		FROM gallery_photos g
		LEFT JOIN contacts c ON c.id = g.contact_id
		WHERE 1=1
	`
	args := []any{}
	if q != "" {
		query += ` AND (g.title LIKE ? OR g.description LIKE ? OR g.location LIKE ? OR c.name LIKE ?)`
		like := "%" + q + "%"
		args = append(args, like, like, like, like)
	}
	if contactID != "" {
		query += ` AND g.contact_id = ?`
		args = append(args, contactID)
	}
	query += ` ORDER BY g.work_date DESC, g.id DESC`

	rows, err := a.DB.Query(a.q(query), args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil data gallery")
		return
	}
	defer rows.Close()

	photos := []models.GalleryPhoto{}
	for rows.Next() {
		var p models.GalleryPhoto
		var cid sql.NullInt64
		if err := rows.Scan(
			&p.ID, &p.Title, &p.Description, &p.WorkDate, &p.Location,
			&cid, &p.ContactName, &p.FilePath, &p.OriginalName, &p.CreatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca data foto gallery")
			return
		}
		if cid.Valid {
			v := cid.Int64
			p.ContactID = &v
		}
		photos = append(photos, p)
	}

	writeJSON(w, http.StatusOK, "", photos)
}

func (a *App) UploadGallery(w http.ResponseWriter, r *http.Request) {
	if err := r.ParseMultipartForm(10 << 20); err != nil {
		writeError(w, http.StatusBadRequest, "Ukuran file terlalu besar atau form tidak valid")
		return
	}

	title := strings.TrimSpace(r.FormValue("title"))
	description := strings.TrimSpace(r.FormValue("description"))
	workDate := strings.TrimSpace(r.FormValue("work_date"))
	location := strings.TrimSpace(r.FormValue("location"))
	contactIDStr := strings.TrimSpace(r.FormValue("contact_id"))

	if title == "" || description == "" {
		writeError(w, http.StatusBadRequest, "Judul dan keterangan deskripsi foto wajib diisi")
		return
	}
	if workDate == "" {
		workDate = time.Now().Format("2006-01-02")
	}

	file, header, err := r.FormFile("photo")
	if err != nil {
		writeError(w, http.StatusBadRequest, "File foto bukti pengerjaan wajib dipilih")
		return
	}
	defer file.Close()

	ext := strings.ToLower(filepath.Ext(header.Filename))
	mimeType := ""
	switch ext {
	case ".jpg", ".jpeg":
		mimeType = "image/jpeg"
	case ".png":
		mimeType = "image/png"
	case ".webp":
		mimeType = "image/webp"
	case ".gif":
		mimeType = "image/gif"
	default:
		writeError(w, http.StatusBadRequest, "Format file harus berupa gambar (.jpg, .jpeg, .png, .webp, .gif)")
		return
	}

	var contactID any
	if contactIDStr != "" {
		if parsed, err := strconv.ParseInt(contactIDStr, 10, 64); err == nil && parsed > 0 {
			contactID = parsed
		}
	}

	var userID any
	if claims, ok := auth.UserFromContext(r.Context()); ok {
		userID = claims.UserID
	}

	var publicPath string
	var diskPath string

	if a.Cfg.IsVercel {
		raw, err := io.ReadAll(io.LimitReader(file, 3*1024*1024+1))
		if err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca file gambar")
			return
		}
		if len(raw) > 3*1024*1024 {
			writeError(w, http.StatusBadRequest, "Ukuran foto di mode Vercel serverless maksimal 3MB")
			return
		}
		publicPath = fmt.Sprintf("data:%s;base64,%s", mimeType, base64.StdEncoding.EncodeToString(raw))
	} else {
		galleryDir := filepath.Join(a.Cfg.UploadDir, "gallery")
		if err := os.MkdirAll(galleryDir, 0o755); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal menyiapkan direktori upload")
			return
		}

		randSuffix, _ := auth.RandomState()
		if len(randSuffix) > 10 {
			randSuffix = randSuffix[:10]
		}
		fileName := fmt.Sprintf("work_%d_%s%s", time.Now().Unix(), randSuffix, ext)
		diskPath = filepath.Join(galleryDir, fileName)

		dst, err := os.Create(diskPath)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal menyimpan file gambar ke server")
			return
		}
		defer dst.Close()

		if _, err := io.Copy(dst, file); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal menulis isi file gambar")
			return
		}
		publicPath = "/uploads/gallery/" + fileName
	}

	id, err := a.Store.InsertAndGetID(a.DB, `
		INSERT INTO gallery_photos (title, description, work_date, location, contact_id, file_path, original_name, uploaded_by)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		title, description, workDate, location, contactID, publicPath, header.Filename, userID,
	)
	if err != nil {
		if diskPath != "" {
			_ = os.Remove(diskPath)
		}
		writeError(w, http.StatusInternalServerError, "Gagal menyimpan metadata foto ke database")
		return
	}

	writeJSON(w, http.StatusCreated, "Foto bukti pengerjaan berhasil diunggah ke Gallery!", map[string]any{
		"id":        id,
		"file_path": publicPath,
	})
}

func (a *App) UpdateGallery(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var req struct {
		Title       string `json:"title"`
		Description string `json:"description"`
		WorkDate    string `json:"work_date"`
		Location    string `json:"location"`
		ContactID   *int64 `json:"contact_id"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data tidak valid")
		return
	}

	req.Title = strings.TrimSpace(req.Title)
	req.Description = strings.TrimSpace(req.Description)
	if req.Title == "" || req.Description == "" {
		writeError(w, http.StatusBadRequest, "Judul dan deskripsi foto wajib diisi")
		return
	}

	res, err := a.DB.Exec(a.q(`
		UPDATE gallery_photos
		SET title = ?, description = ?, work_date = ?, location = ?, contact_id = ?
		WHERE id = ?`),
		req.Title, req.Description, req.WorkDate, strings.TrimSpace(req.Location), req.ContactID, id,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memperbarui keterangan foto")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Foto tidak ditemukan")
		return
	}

	writeJSON(w, http.StatusOK, "Keterangan foto berhasil diperbarui!", nil)
}

func (a *App) DeleteGallery(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var filePath string
	if err := a.DB.QueryRow(a.q(`SELECT file_path FROM gallery_photos WHERE id = ?`), id).Scan(&filePath); err != nil {
		writeError(w, http.StatusNotFound, "Foto tidak ditemukan")
		return
	}

	if _, err := a.DB.Exec(a.q(`DELETE FROM gallery_photos WHERE id = ?`), id); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus data foto")
		return
	}

	if strings.HasPrefix(filePath, "/uploads/gallery/") {
		fileName := filepath.Base(filePath)
		if fileName != "" && fileName != "." {
			_ = os.Remove(filepath.Join(a.Cfg.UploadDir, "gallery", fileName))
		}
	}

	writeJSON(w, http.StatusOK, "Foto bukti pengerjaan berhasil dihapus", nil)
}
