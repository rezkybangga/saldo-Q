package handlers

import (
	"database/sql"
	"encoding/base64"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"saldo-q/internal/auth"
	"saldo-q/internal/models"
)

func (a *App) ListAssets(w http.ResponseWriter, r *http.Request) {
	category := strings.TrimSpace(r.URL.Query().Get("category"))
	q := strings.TrimSpace(r.URL.Query().Get("q"))

	query := `
		SELECT id, asset_code, name, category, specifications, quantity, unit_value, total_value,
		       purchase_date, condition_status, location, completeness_notes, item_photo,
		       COALESCE(plate_number, ''), COALESCE(plate_photo, ''),
		       COALESCE(dispatch_status, 'STANDBY'), current_driver_id, COALESCE(current_driver_name, ''),
		       COALESCE(current_destination, ''), COALESCE(current_cargo, ''), COALESCE(last_dispatch_at, ''),
		       created_at, updated_at
		FROM company_assets
		WHERE 1=1
	`
	args := []any{}
	if category != "" {
		query += ` AND category = ?`
		args = append(args, category)
	}
	if q != "" {
		query += ` AND (asset_code LIKE ? OR name LIKE ? OR specifications LIKE ? OR location LIKE ? OR completeness_notes LIKE ? OR COALESCE(plate_number, '') LIKE ?)`
		like := "%" + q + "%"
		args = append(args, like, like, like, like, like, like)
	}
	query += ` ORDER BY id DESC`

	rows, err := a.DB.Query(a.q(query), args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil data aset perusahaan")
		return
	}
	defer rows.Close()

	assets := []models.CompanyAsset{}
	for rows.Next() {
		var it models.CompanyAsset
		var drvID sql.NullInt64
		if err := rows.Scan(
			&it.ID, &it.AssetCode, &it.Name, &it.Category, &it.Specifications,
			&it.Quantity, &it.UnitValue, &it.TotalValue, &it.PurchaseDate,
			&it.ConditionStatus, &it.Location, &it.CompletenessNotes, &it.ItemPhoto,
			&it.PlateNumber, &it.PlatePhoto,
			&it.DispatchStatus, &drvID, &it.CurrentDriverName,
			&it.CurrentDestination, &it.CurrentCargo, &it.LastDispatchAt,
			&it.CreatedAt, &it.UpdatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca data aset perusahaan")
			return
		}
		if drvID.Valid {
			v := drvID.Int64
			it.CurrentDriverID = &v
		}
		it.Attachments = a.loadAssetAttachments(it.ID)
		assets = append(assets, it)
	}

	writeJSON(w, http.StatusOK, "", assets)
}

func (a *App) GetAsset(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var it models.CompanyAsset
	var drvID sql.NullInt64
	err = a.DB.QueryRow(a.q(`
		SELECT id, asset_code, name, category, specifications, quantity, unit_value, total_value,
		       purchase_date, condition_status, location, completeness_notes, item_photo,
		       COALESCE(plate_number, ''), COALESCE(plate_photo, ''),
		       COALESCE(dispatch_status, 'STANDBY'), current_driver_id, COALESCE(current_driver_name, ''),
		       COALESCE(current_destination, ''), COALESCE(current_cargo, ''), COALESCE(last_dispatch_at, ''),
		       created_at, updated_at
		FROM company_assets WHERE id = ?
	`), id).Scan(
		&it.ID, &it.AssetCode, &it.Name, &it.Category, &it.Specifications,
		&it.Quantity, &it.UnitValue, &it.TotalValue, &it.PurchaseDate,
		&it.ConditionStatus, &it.Location, &it.CompletenessNotes, &it.ItemPhoto,
		&it.PlateNumber, &it.PlatePhoto,
		&it.DispatchStatus, &drvID, &it.CurrentDriverName,
		&it.CurrentDestination, &it.CurrentCargo, &it.LastDispatchAt,
		&it.CreatedAt, &it.UpdatedAt,
	)
	if err != nil {
		writeError(w, http.StatusNotFound, "Data aset tidak ditemukan")
		return
	}
	if drvID.Valid {
		v := drvID.Int64
		it.CurrentDriverID = &v
	}
	it.Attachments = a.loadAssetAttachments(it.ID)
	writeJSON(w, http.StatusOK, "", it)
}

func (a *App) CreateAsset(w http.ResponseWriter, r *http.Request) {
	if err := r.ParseMultipartForm(20 << 20); err != nil {
		writeError(w, http.StatusBadRequest, "Data form aset terlalu besar atau tidak valid")
		return
	}

	name := strings.TrimSpace(r.FormValue("name"))
	category := strings.TrimSpace(r.FormValue("category"))
	specifications := strings.TrimSpace(r.FormValue("specifications"))
	purchaseDate := strings.TrimSpace(r.FormValue("purchase_date"))
	conditionStatus := strings.TrimSpace(r.FormValue("condition_status"))
	location := strings.TrimSpace(r.FormValue("location"))
	completenessNotes := strings.TrimSpace(r.FormValue("completeness_notes"))
	assetCode := strings.TrimSpace(r.FormValue("asset_code"))
	plateNumber := strings.ToUpper(strings.TrimSpace(r.FormValue("plate_number")))

	qty, _ := strconv.ParseFloat(strings.TrimSpace(r.FormValue("quantity")), 64)
	if qty <= 0 {
		qty = 1
	}
	unitVal, _ := strconv.ParseFloat(strings.TrimSpace(r.FormValue("unit_value")), 64)
	if unitVal < 0 {
		unitVal = 0
	}
	totalVal := qty * unitVal

	if name == "" {
		writeError(w, http.StatusBadRequest, "Nama aset wajib diisi")
		return
	}
	if category == "" {
		category = "Kendaraan"
	}
	if conditionStatus == "" {
		conditionStatus = "Baik"
	}
	if assetCode == "" {
		assetCode = a.generateCode("company_assets", "asset_code", "AST")
	}

	var itemPhotoPath string
	if file, header, err := r.FormFile("item_photo"); err == nil {
		defer file.Close()
		saved, err := a.saveAssetImage(file, header)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		itemPhotoPath = saved
	}

	var platePhotoPath string
	if file, header, err := r.FormFile("plate_photo"); err == nil {
		defer file.Close()
		saved, err := a.saveAssetImage(file, header)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		platePhotoPath = saved
	}

	var userID any
	if claims, ok := auth.UserFromContext(r.Context()); ok {
		userID = claims.UserID
	}

	assetID, err := a.Store.InsertAndGetID(a.DB, `
		INSERT INTO company_assets (
			asset_code, name, category, specifications, quantity, unit_value, total_value,
			purchase_date, condition_status, location, completeness_notes, item_photo, plate_number, plate_photo, created_by
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		assetCode, name, category, specifications, qty, unitVal, totalVal,
		purchaseDate, conditionStatus, location, completenessNotes, itemPhotoPath, plateNumber, platePhotoPath, userID,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Gagal menyimpan aset perusahaan (kode aset mungkin sudah ada)")
		return
	}

	a.saveQueuedAttachments(r, assetID)

	writeJSON(w, http.StatusCreated, "Aset '"+name+"' ("+assetCode+") berhasil disimpan!", map[string]any{
		"id":         assetID,
		"asset_code": assetCode,
	})
}

func (a *App) UpdateAsset(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := r.ParseMultipartForm(20 << 20); err != nil {
		writeError(w, http.StatusBadRequest, "Data form aset tidak valid")
		return
	}

	name := strings.TrimSpace(r.FormValue("name"))
	category := strings.TrimSpace(r.FormValue("category"))
	specifications := strings.TrimSpace(r.FormValue("specifications"))
	purchaseDate := strings.TrimSpace(r.FormValue("purchase_date"))
	conditionStatus := strings.TrimSpace(r.FormValue("condition_status"))
	location := strings.TrimSpace(r.FormValue("location"))
	completenessNotes := strings.TrimSpace(r.FormValue("completeness_notes"))
	plateNumber := strings.ToUpper(strings.TrimSpace(r.FormValue("plate_number")))

	qty, _ := strconv.ParseFloat(strings.TrimSpace(r.FormValue("quantity")), 64)
	if qty <= 0 {
		qty = 1
	}
	unitVal, _ := strconv.ParseFloat(strings.TrimSpace(r.FormValue("unit_value")), 64)
	if unitVal < 0 {
		unitVal = 0
	}
	totalVal := qty * unitVal

	if name == "" {
		writeError(w, http.StatusBadRequest, "Nama aset wajib diisi")
		return
	}

	var existingPhoto, existingPlatePhoto string
	if err := a.DB.QueryRow(a.q(`SELECT item_photo, COALESCE(plate_photo, '') FROM company_assets WHERE id = ?`), id).Scan(&existingPhoto, &existingPlatePhoto); err != nil {
		writeError(w, http.StatusNotFound, "Data aset tidak ditemukan")
		return
	}

	itemPhotoPath := existingPhoto
	if file, header, err := r.FormFile("item_photo"); err == nil {
		defer file.Close()
		saved, err := a.saveAssetImage(file, header)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		itemPhotoPath = saved
	}

	platePhotoPath := existingPlatePhoto
	if file, header, err := r.FormFile("plate_photo"); err == nil {
		defer file.Close()
		saved, err := a.saveAssetImage(file, header)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		platePhotoPath = saved
	}

	_, err = a.DB.Exec(a.q(`
		UPDATE company_assets SET
			name = ?, category = ?, specifications = ?, quantity = ?, unit_value = ?, total_value = ?,
			purchase_date = ?, condition_status = ?, location = ?, completeness_notes = ?,
			item_photo = ?, plate_number = ?, plate_photo = ?, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`),
		name, category, specifications, qty, unitVal, totalVal,
		purchaseDate, conditionStatus, location, completenessNotes, itemPhotoPath, plateNumber, platePhotoPath, id,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memperbarui data aset")
		return
	}

	a.saveQueuedAttachments(r, id)

	writeJSON(w, http.StatusOK, "Data aset '"+name+"' berhasil diperbarui!", nil)
}

func (a *App) AddAssetAttachment(w http.ResponseWriter, r *http.Request) {
	assetID, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := r.ParseMultipartForm(10 << 20); err != nil {
		writeError(w, http.StatusBadRequest, "Ukuran file terlalu besar atau form tidak valid")
		return
	}

	docLabel := strings.TrimSpace(r.FormValue("doc_label"))
	if docLabel == "" {
		docLabel = "Surat Kelengkapan"
	}

	file, header, err := r.FormFile("photo")
	if err != nil {
		writeError(w, http.StatusBadRequest, "File foto surat / kelengkapan wajib dipilih")
		return
	}
	defer file.Close()

	savedPath, err := a.saveAssetImage(file, header)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	attID, err := a.Store.InsertAndGetID(a.DB, `
		INSERT INTO asset_attachments (asset_id, doc_label, file_path, original_name)
		VALUES (?, ?, ?, ?)`,
		assetID, docLabel, savedPath, header.Filename,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyimpan lampiran surat aset")
		return
	}

	writeJSON(w, http.StatusCreated, "Foto kelengkapan '"+docLabel+"' berhasil ditambahkan!", map[string]any{
		"id":        attID,
		"file_path": savedPath,
	})
}

func (a *App) DeleteAssetAttachment(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var filePath string
	if err := a.DB.QueryRow(a.q(`SELECT file_path FROM asset_attachments WHERE id = ?`), id).Scan(&filePath); err != nil {
		writeError(w, http.StatusNotFound, "Lampiran tidak ditemukan")
		return
	}

	if _, err := a.DB.Exec(a.q(`DELETE FROM asset_attachments WHERE id = ?`), id); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus lampiran")
		return
	}

	a.removeLocalAssetFile(filePath)
	writeJSON(w, http.StatusOK, "Foto kelengkapan berhasil dihapus", nil)
}

func (a *App) DeleteAsset(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var itemPhoto, platePhoto string
	if err := a.DB.QueryRow(a.q(`SELECT item_photo, COALESCE(plate_photo, '') FROM company_assets WHERE id = ?`), id).Scan(&itemPhoto, &platePhoto); err != nil {
		writeError(w, http.StatusNotFound, "Aset tidak ditemukan")
		return
	}
	atts := a.loadAssetAttachments(id)

	if _, err := a.DB.Exec(a.q(`DELETE FROM company_assets WHERE id = ?`), id); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus data aset")
		return
	}

	a.removeLocalAssetFile(itemPhoto)
	a.removeLocalAssetFile(platePhoto)
	for _, att := range atts {
		a.removeLocalAssetFile(att.FilePath)
	}

	writeJSON(w, http.StatusOK, "Data aset perusahaan berhasil dihapus", nil)
}

func (a *App) saveQueuedAttachments(r *http.Request, assetID int64) {
	if r.MultipartForm == nil {
		return
	}
	files := r.MultipartForm.File["attachments"]
	labels := r.MultipartForm.Value["attachment_labels"]
	for i, fh := range files {
		f, err := fh.Open()
		if err != nil {
			continue
		}
		savedPath, saveErr := a.saveAssetImage(f, fh)
		f.Close()
		if saveErr != nil {
			continue
		}
		label := "Surat Kelengkapan"
		if i < len(labels) && strings.TrimSpace(labels[i]) != "" {
			label = strings.TrimSpace(labels[i])
		}
		_, _ = a.Store.InsertAndGetID(a.DB, `
			INSERT INTO asset_attachments (asset_id, doc_label, file_path, original_name)
			VALUES (?, ?, ?, ?)`,
			assetID, label, savedPath, fh.Filename,
		)
	}
}

func (a *App) loadAssetAttachments(assetID int64) []models.AssetAttachment {
	rows, err := a.DB.Query(a.q(`
		SELECT id, asset_id, doc_label, file_path, original_name, created_at
		FROM asset_attachments WHERE asset_id = ? ORDER BY id ASC
	`), assetID)
	if err != nil {
		return []models.AssetAttachment{}
	}
	defer rows.Close()

	list := []models.AssetAttachment{}
	for rows.Next() {
		var att models.AssetAttachment
		if err := rows.Scan(&att.ID, &att.AssetID, &att.DocLabel, &att.FilePath, &att.OriginalName, &att.CreatedAt); err == nil {
			list = append(list, att)
		}
	}
	return list
}

func (a *App) saveAssetImage(file multipart.File, header *multipart.FileHeader) (string, error) {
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
		return "", fmt.Errorf("format file '%s' harus berupa gambar (.jpg, .jpeg, .png, .webp, .gif)", header.Filename)
	}

	if a.Cfg.IsVercel {
		raw, err := io.ReadAll(io.LimitReader(file, 2*1024*1024+1))
		if err != nil {
			return "", fmt.Errorf("gagal membaca file gambar")
		}
		if len(raw) > 2*1024*1024 {
			return "", fmt.Errorf("ukuran masing-masing gambar di Vercel maksimal 2MB")
		}
		return fmt.Sprintf("data:%s;base64,%s", mimeType, base64.StdEncoding.EncodeToString(raw)), nil
	}

	assetsDir := filepath.Join(a.Cfg.UploadDir, "assets")
	if err := os.MkdirAll(assetsDir, 0o755); err != nil {
		return "", fmt.Errorf("gagal menyiapkan folder upload aset")
	}

	randSuffix, _ := auth.RandomState()
	if len(randSuffix) > 10 {
		randSuffix = randSuffix[:10]
	}
	fileName := fmt.Sprintf("asset_%d_%s%s", time.Now().Unix(), randSuffix, ext)
	diskPath := filepath.Join(assetsDir, fileName)

	dst, err := os.Create(diskPath)
	if err != nil {
		return "", fmt.Errorf("gagal menyimpan file gambar aset")
	}
	defer dst.Close()

	if _, err := io.Copy(dst, file); err != nil {
		return "", fmt.Errorf("gagal menulis isi file gambar aset")
	}
	return "/uploads/assets/" + fileName, nil
}

func (a *App) removeLocalAssetFile(filePath string) {
	if strings.HasPrefix(filePath, "/uploads/assets/") {
		name := filepath.Base(filePath)
		if name != "" && name != "." {
			_ = os.Remove(filepath.Join(a.Cfg.UploadDir, "assets", name))
		}
	}
}
