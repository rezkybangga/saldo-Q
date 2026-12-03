package handlers

import (
	"database/sql"
	"net/http"
	"strings"
	"time"

	"saldo-q/internal/models"
)

func (a *App) ListLetters(w http.ResponseWriter, r *http.Request) {
	letterType := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("letter_type")))
	q := strings.TrimSpace(r.URL.Query().Get("q"))

	query := `
		SELECT id, letter_type, letter_number, letter_date, subject, contact_id,
		       recipient_name, recipient_title, recipient_address, recipient_phone,
		       sender_name, sender_title, attachment, status, payload_json, created_at, updated_at
		FROM letters
		WHERE 1=1
	`
	args := []any{}
	if letterType != "" {
		query += ` AND letter_type = ?`
		args = append(args, letterType)
	}
	if q != "" {
		query += ` AND (letter_number LIKE ? OR subject LIKE ? OR recipient_name LIKE ?)`
		like := "%" + q + "%"
		args = append(args, like, like, like)
	}
	query += ` ORDER BY letter_date DESC, id DESC`

	rows, err := a.DB.Query(a.q(query), args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil data e-Surat")
		return
	}
	defer rows.Close()

	list := []models.Letter{}
	for rows.Next() {
		var l models.Letter
		var cid sql.NullInt64
		if err := rows.Scan(
			&l.ID, &l.LetterType, &l.LetterNumber, &l.LetterDate, &l.Subject, &cid,
			&l.RecipientName, &l.RecipientTitle, &l.RecipientAddress, &l.RecipientPhone,
			&l.SenderName, &l.SenderTitle, &l.Attachment, &l.Status, &l.PayloadJSON,
			&l.CreatedAt, &l.UpdatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca data e-Surat")
			return
		}
		if cid.Valid {
			v := cid.Int64
			l.ContactID = &v
		}
		list = append(list, l)
	}

	writeJSON(w, http.StatusOK, "", list)
}

func (a *App) CreateLetter(w http.ResponseWriter, r *http.Request) {
	var req models.Letter
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data surat tidak valid")
		return
	}

	req.LetterType = strings.ToUpper(strings.TrimSpace(req.LetterType))
	req.Subject = strings.TrimSpace(req.Subject)
	req.RecipientName = strings.TrimSpace(req.RecipientName)

	if req.LetterType != "SURAT_JALAN" && req.LetterType != "SURAT_PENAWARAN" && req.LetterType != "SURAT_KERJASAMA" {
		writeError(w, http.StatusBadRequest, "Jenis surat harus SURAT_JALAN, SURAT_PENAWARAN, atau SURAT_KERJASAMA")
		return
	}
	if req.Subject == "" || req.RecipientName == "" {
		writeError(w, http.StatusBadRequest, "Perihal/judul surat dan nama tujuan wajib diisi")
		return
	}
	if req.LetterDate == "" {
		req.LetterDate = time.Now().Format("2006-01-02")
	}
	if req.Status == "" {
		req.Status = "TERKIRIM"
	}
	if req.PayloadJSON == "" {
		req.PayloadJSON = "{}"
	}
	if req.Attachment == "" {
		req.Attachment = "-"
	}

	prefix := map[string]string{
		"SURAT_JALAN":     "SJ",
		"SURAT_PENAWARAN": "SPW",
		"SURAT_KERJASAMA": "PKS",
	}[req.LetterType]

	if strings.TrimSpace(req.LetterNumber) == "" {
		req.LetterNumber = a.generateCode("letters", "letter_number", prefix)
	}

	id, err := a.Store.InsertAndGetID(a.DB, `
		INSERT INTO letters (
			letter_type, letter_number, letter_date, subject, contact_id,
			recipient_name, recipient_title, recipient_address, recipient_phone,
			sender_name, sender_title, attachment, status, payload_json
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		req.LetterType, req.LetterNumber, req.LetterDate, req.Subject, req.ContactID,
		req.RecipientName, req.RecipientTitle, req.RecipientAddress, req.RecipientPhone,
		req.SenderName, req.SenderTitle, req.Attachment, req.Status, req.PayloadJSON,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Gagal menyimpan surat (nomor surat mungkin sudah ada)")
		return
	}

	req.ID = id
	writeJSON(w, http.StatusCreated, "e-Surat "+req.LetterNumber+" berhasil dibuat!", req)
}

func (a *App) UpdateLetter(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var req models.Letter
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data surat tidak valid")
		return
	}

	req.Subject = strings.TrimSpace(req.Subject)
	req.RecipientName = strings.TrimSpace(req.RecipientName)
	if req.Subject == "" || req.RecipientName == "" {
		writeError(w, http.StatusBadRequest, "Perihal/judul surat dan nama tujuan wajib diisi")
		return
	}
	if req.PayloadJSON == "" {
		req.PayloadJSON = "{}"
	}

	res, err := a.DB.Exec(a.q(`
		UPDATE letters SET
			letter_date = ?, subject = ?, contact_id = ?,
			recipient_name = ?, recipient_title = ?, recipient_address = ?, recipient_phone = ?,
			sender_name = ?, sender_title = ?, attachment = ?, status = ?, payload_json = ?,
			updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`),
		req.LetterDate, req.Subject, req.ContactID,
		req.RecipientName, req.RecipientTitle, req.RecipientAddress, req.RecipientPhone,
		req.SenderName, req.SenderTitle, req.Attachment, req.Status, req.PayloadJSON, id,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Gagal memperbarui e-Surat")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "e-Surat tidak ditemukan")
		return
	}

	writeJSON(w, http.StatusOK, "e-Surat berhasil diperbarui!", nil)
}

func (a *App) DeleteLetter(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	res, err := a.DB.Exec(a.q(`DELETE FROM letters WHERE id = ?`), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus e-Surat")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "e-Surat tidak ditemukan")
		return
	}
	writeJSON(w, http.StatusOK, "e-Surat berhasil dihapus", nil)
}
