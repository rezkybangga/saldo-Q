package handlers

import (
	"database/sql"
	"net/http"
	"strings"

	"saldo-q/internal/models"
)

func (a *App) ListContactCategories(w http.ResponseWriter, r *http.Request) {
	rows, err := a.DB.Query(`
		SELECT cc.id, cc.name, cc.color, cc.is_default, cc.created_at,
		       (SELECT COUNT(*) FROM contacts c WHERE c.category_id = cc.id) AS usage_count
		FROM contact_categories cc
		ORDER BY cc.name ASC
	`)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil kategori customer")
		return
	}
	defer rows.Close()

	categories := []models.ContactCategory{}
	for rows.Next() {
		var c models.ContactCategory
		var isDef int
		if err := rows.Scan(&c.ID, &c.Name, &c.Color, &isDef, &c.CreatedAt, &c.UsageCount); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca kategori customer")
			return
		}
		c.IsDefault = isDef == 1
		categories = append(categories, c)
	}

	writeJSON(w, http.StatusOK, "", categories)
}

func (a *App) CreateContactCategory(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Name  string `json:"name"`
		Color string `json:"color"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data kategori tidak valid")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	req.Color = strings.TrimSpace(req.Color)
	if req.Name == "" {
		writeError(w, http.StatusBadRequest, "Nama kategori wajib diisi")
		return
	}
	if req.Color == "" {
		req.Color = "building"
	}

	id, err := a.Store.InsertAndGetID(
		a.DB,
		`INSERT INTO contact_categories (name, color, is_default) VALUES (?, ?, 0)`,
		req.Name, req.Color,
	)
	if err != nil {
		writeError(w, http.StatusConflict, "Kategori '"+req.Name+"' sudah ada")
		return
	}

	writeJSON(w, http.StatusCreated, "Kategori baru '"+req.Name+"' berhasil ditambahkan!", models.ContactCategory{
		ID:        id,
		Name:      req.Name,
		Color:     req.Color,
		IsDefault: false,
	})
}

func (a *App) UpdateContactCategory(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var req struct {
		Name  string `json:"name"`
		Color string `json:"color"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data kategori tidak valid")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	req.Color = strings.TrimSpace(req.Color)
	if req.Name == "" {
		writeError(w, http.StatusBadRequest, "Nama kategori wajib diisi")
		return
	}
	if req.Color == "" {
		req.Color = "building"
	}

	var existsID int64
	if err := a.DB.QueryRow(a.q(`SELECT id FROM contact_categories WHERE id = ?`), id).Scan(&existsID); err != nil {
		writeError(w, http.StatusNotFound, "Kategori tidak ditemukan")
		return
	}

	if _, err := a.DB.Exec(
		a.q(`UPDATE contact_categories SET name = ?, color = ? WHERE id = ?`),
		req.Name, req.Color, id,
	); err != nil {
		writeError(w, http.StatusConflict, "Kategori '"+req.Name+"' sudah digunakan")
		return
	}

	writeJSON(w, http.StatusOK, "Kategori '"+req.Name+"' berhasil diperbarui!", models.ContactCategory{
		ID:    id,
		Name:  req.Name,
		Color: req.Color,
	})
}

func (a *App) DeleteContactCategory(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var existsID int64
	if err := a.DB.QueryRow(a.q(`SELECT id FROM contact_categories WHERE id = ?`), id).Scan(&existsID); err != nil {
		writeError(w, http.StatusNotFound, "Kategori tidak ditemukan")
		return
	}

	var usedCount int
	_ = a.DB.QueryRow(a.q(`SELECT COUNT(*) FROM contacts WHERE category_id = ?`), id).Scan(&usedCount)
	if usedCount > 0 {
		writeError(w, http.StatusBadRequest, "Kategori masih digunakan oleh data customer. Pindahkan atau hapus data customer terlebih dahulu.")
		return
	}

	if _, err := a.DB.Exec(a.q(`DELETE FROM contact_categories WHERE id = ?`), id); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus kategori")
		return
	}

	writeJSON(w, http.StatusOK, "Kategori berhasil dihapus", nil)
}

func (a *App) ListContacts(w http.ResponseWriter, r *http.Request) {
	categoryID := strings.TrimSpace(r.URL.Query().Get("category_id"))
	q := strings.TrimSpace(r.URL.Query().Get("q"))

	query := `
		SELECT c.id, c.category_id, cc.name, cc.color, c.name, c.pic_name, c.phone, c.email,
		       c.address, c.maps_url, c.latitude, c.longitude, c.notes, c.created_at, c.updated_at
		FROM contacts c
		JOIN contact_categories cc ON cc.id = c.category_id
		WHERE 1=1
	`
	args := []any{}
	if categoryID != "" {
		query += ` AND c.category_id = ?`
		args = append(args, categoryID)
	}
	if q != "" {
		query += ` AND (c.name LIKE ? OR c.phone LIKE ? OR c.address LIKE ? OR c.pic_name LIKE ?)`
		like := "%" + q + "%"
		args = append(args, like, like, like, like)
	}
	query += ` ORDER BY c.updated_at DESC, c.id DESC`

	rows, err := a.DB.Query(a.q(query), args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil data relasi/kontak")
		return
	}
	defer rows.Close()

	list := []models.Contact{}
	for rows.Next() {
		var c models.Contact
		var lat, lng sql.NullFloat64
		if err := rows.Scan(
			&c.ID, &c.CategoryID, &c.CategoryName, &c.CategoryColor,
			&c.Name, &c.PICName, &c.Phone, &c.Email, &c.Address,
			&c.MapsURL, &lat, &lng, &c.Notes, &c.CreatedAt, &c.UpdatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca data kontak")
			return
		}
		if lat.Valid {
			v := lat.Float64
			c.Latitude = &v
		}
		if lng.Valid {
			v := lng.Float64
			c.Longitude = &v
		}
		list = append(list, c)
	}

	writeJSON(w, http.StatusOK, "", list)
}

func (a *App) CreateContact(w http.ResponseWriter, r *http.Request) {
	var req models.Contact
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data kontak tidak valid")
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	req.Phone = strings.TrimSpace(req.Phone)
	req.Address = strings.TrimSpace(req.Address)
	if req.CategoryID <= 0 || req.Name == "" || req.Phone == "" || req.Address == "" {
		writeError(w, http.StatusBadRequest, "Kategori, nama, nomor telepon, dan alamat wajib diisi")
		return
	}

	id, err := a.Store.InsertAndGetID(
		a.DB,
		`INSERT INTO contacts (category_id, name, pic_name, phone, email, address, maps_url, latitude, longitude, notes)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		req.CategoryID, req.Name, strings.TrimSpace(req.PICName), req.Phone,
		strings.TrimSpace(req.Email), req.Address, strings.TrimSpace(req.MapsURL),
		req.Latitude, req.Longitude, strings.TrimSpace(req.Notes),
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Gagal menyimpan data kontak: pastikan kategori valid")
		return
	}

	req.ID = id
	writeJSON(w, http.StatusCreated, "Data kontak '"+req.Name+"' berhasil disimpan!", req)
}

func (a *App) UpdateContact(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var req models.Contact
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data kontak tidak valid")
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	req.Phone = strings.TrimSpace(req.Phone)
	req.Address = strings.TrimSpace(req.Address)
	if req.CategoryID <= 0 || req.Name == "" || req.Phone == "" || req.Address == "" {
		writeError(w, http.StatusBadRequest, "Kategori, nama, nomor telepon, dan alamat wajib diisi")
		return
	}

	res, err := a.DB.Exec(
		a.q(`UPDATE contacts
		 SET category_id = ?, name = ?, pic_name = ?, phone = ?, email = ?,
		     address = ?, maps_url = ?, latitude = ?, longitude = ?, notes = ?,
		     updated_at = CURRENT_TIMESTAMP
		 WHERE id = ?`),
		req.CategoryID, req.Name, strings.TrimSpace(req.PICName), req.Phone,
		strings.TrimSpace(req.Email), req.Address, strings.TrimSpace(req.MapsURL),
		req.Latitude, req.Longitude, strings.TrimSpace(req.Notes), id,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Gagal memperbarui data kontak")
		return
	}
	affected, _ := res.RowsAffected()
	if affected == 0 {
		writeError(w, http.StatusNotFound, "Data kontak tidak ditemukan")
		return
	}

	req.ID = id
	writeJSON(w, http.StatusOK, "Data kontak '"+req.Name+"' berhasil diperbarui!", req)
}

func (a *App) DeleteContact(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	res, err := a.DB.Exec(a.q(`DELETE FROM contacts WHERE id = ?`), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus data kontak")
		return
	}
	affected, _ := res.RowsAffected()
	if affected == 0 {
		writeError(w, http.StatusNotFound, "Data kontak tidak ditemukan")
		return
	}

	writeJSON(w, http.StatusOK, "Data kontak berhasil dihapus", nil)
}
