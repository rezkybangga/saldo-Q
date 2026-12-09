package handlers

import (
	"database/sql"
	"net/http"
	"strings"

	"saldo-q/internal/models"
)

func inferPositionType(categoryName, positionTitle string, level int) string {
	lower := strings.ToLower(strings.TrimSpace(categoryName + " " + positionTitle))
	if level <= 1 || strings.Contains(lower, "direktur") || strings.Contains(lower, "komisaris") || strings.Contains(lower, "owner") {
		return "DIREKTUR"
	}
	return "PEGAWAI"
}

func (a *App) ListStructuralCategories(w http.ResponseWriter, r *http.Request) {
	rows, err := a.DB.Query(`
		SELECT id, name, hierarchy_level, color, created_at
		FROM structural_categories
		ORDER BY hierarchy_level ASC, name ASC
	`)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil daftar kategori jabatan")
		return
	}
	defer rows.Close()

	list := []models.StructuralCategory{}
	for rows.Next() {
		var c models.StructuralCategory
		if err := rows.Scan(&c.ID, &c.Name, &c.HierarchyLevel, &c.Color, &c.CreatedAt); err == nil {
			list = append(list, c)
		}
	}
	writeJSON(w, http.StatusOK, "", list)
}

func (a *App) CreateStructuralCategory(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Name           string `json:"name"`
		HierarchyLevel int    `json:"hierarchy_level"`
		Color          string `json:"color"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format kategori jabatan tidak valid")
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		writeError(w, http.StatusBadRequest, "Nama kategori jabatan wajib diisi (contoh: Driver, Direktur, Pegawai Admin)")
		return
	}
	if req.HierarchyLevel < 1 || req.HierarchyLevel > 6 {
		req.HierarchyLevel = 3
	}
	req.Color = strings.TrimSpace(req.Color)
	if req.Color == "" {
		req.Color = "#059669"
	}

	id, err := a.Store.InsertAndGetID(
		a.DB,
		`INSERT INTO structural_categories (name, hierarchy_level, color) VALUES (?, ?, ?)`,
		req.Name, req.HierarchyLevel, req.Color,
	)
	if err != nil {
		writeError(w, http.StatusConflict, "Kategori jabatan '"+req.Name+"' sudah ada")
		return
	}

	writeJSON(w, http.StatusCreated, "Kategori jabatan '"+req.Name+"' berhasil ditambahkan!", models.StructuralCategory{
		ID:             id,
		Name:           req.Name,
		HierarchyLevel: req.HierarchyLevel,
		Color:          req.Color,
	})
}

func (a *App) DeleteStructuralCategory(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	res, err := a.DB.Exec(a.q(`DELETE FROM structural_categories WHERE id = ?`), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus kategori jabatan")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Kategori jabatan tidak ditemukan")
		return
	}
	writeJSON(w, http.StatusOK, "Kategori jabatan berhasil dihapus", nil)
}

func (a *App) ListStructuralMembers(w http.ResponseWriter, r *http.Request) {
	posType := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("position_type")))
	category := strings.TrimSpace(r.URL.Query().Get("category"))
	activeOnly := strings.TrimSpace(r.URL.Query().Get("active_only"))

	query := `
		SELECT id, full_name, position_type, position_title,
		       COALESCE(category_name, ''), COALESCE(hierarchy_level, 3), COALESCE(photo_url, ''),
		       nip, phone, email, is_active,
		       COALESCE(duty_status, 'STANDBY'), current_vehicle_id, COALESCE(current_vehicle_plate, ''),
		       COALESCE(current_destination, ''), created_at, updated_at
		FROM structural_members
		WHERE 1=1
	`
	args := []any{}
	if posType == "DIREKTUR" || posType == "PEGAWAI" {
		query += ` AND position_type = ?`
		args = append(args, posType)
	}
	if category != "" {
		query += ` AND LOWER(COALESCE(category_name, '')) = LOWER(?)`
		args = append(args, category)
	}
	if activeOnly == "1" || activeOnly == "true" {
		query += ` AND is_active = 1`
	}
	query += ` ORDER BY COALESCE(hierarchy_level, 3) ASC, CASE WHEN position_type = 'DIREKTUR' THEN 0 ELSE 1 END, full_name ASC`

	rows, err := a.DB.Query(a.q(query), args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil data struktural")
		return
	}
	defer rows.Close()

	list := []models.StructuralMember{}
	for rows.Next() {
		var m models.StructuralMember
		var activeInt int
		var vehID sql.NullInt64
		if err := rows.Scan(
			&m.ID, &m.FullName, &m.PositionType, &m.PositionTitle,
			&m.CategoryName, &m.HierarchyLevel, &m.PhotoURL,
			&m.NIP, &m.Phone, &m.Email, &activeInt,
			&m.DutyStatus, &vehID, &m.CurrentVehiclePlate, &m.CurrentDestination,
			&m.CreatedAt, &m.UpdatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca data struktural")
			return
		}
		if strings.TrimSpace(m.CategoryName) == "" {
			if m.PositionType == "DIREKTUR" {
				m.CategoryName = "Direktur"
				m.HierarchyLevel = 1
			} else {
				m.CategoryName = "Pegawai Admin"
				m.HierarchyLevel = 3
			}
		}
		m.IsActive = activeInt == 1
		if vehID.Valid {
			v := vehID.Int64
			m.CurrentVehicleID = &v
		}
		list = append(list, m)
	}

	writeJSON(w, http.StatusOK, "", list)
}

func (a *App) CreateStructuralMember(w http.ResponseWriter, r *http.Request) {
	var req models.StructuralMember
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data struktural tidak valid")
		return
	}

	req.FullName = strings.TrimSpace(req.FullName)
	req.CategoryName = strings.TrimSpace(req.CategoryName)
	req.PositionTitle = strings.TrimSpace(req.PositionTitle)
	req.PhotoURL = strings.TrimSpace(req.PhotoURL)

	if req.FullName == "" {
		writeError(w, http.StatusBadRequest, "Nama lengkap wajib diisi")
		return
	}
	if req.CategoryName == "" {
		if strings.ToUpper(strings.TrimSpace(req.PositionType)) == "DIREKTUR" {
			req.CategoryName = "Direktur"
		} else {
			req.CategoryName = "Pegawai Admin"
		}
	}
	if req.HierarchyLevel < 1 || req.HierarchyLevel > 6 {
		var catLevel int
		if err := a.DB.QueryRow(a.q(`SELECT hierarchy_level FROM structural_categories WHERE LOWER(name) = LOWER(?)`), req.CategoryName).Scan(&catLevel); err == nil && catLevel >= 1 {
			req.HierarchyLevel = catLevel
		} else if strings.Contains(strings.ToLower(req.CategoryName), "direktur") {
			req.HierarchyLevel = 1
		} else {
			req.HierarchyLevel = 3
		}
	}
	if req.PositionTitle == "" {
		req.PositionTitle = req.CategoryName
	}
	req.PositionType = inferPositionType(req.CategoryName, req.PositionTitle, req.HierarchyLevel)

	activeInt := 1
	if !req.IsActive {
		activeInt = 0
	}

	id, err := a.Store.InsertAndGetID(
		a.DB,
		`INSERT INTO structural_members (full_name, position_type, position_title, category_name, hierarchy_level, photo_url, nip, phone, email, is_active)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		req.FullName, req.PositionType, req.PositionTitle, req.CategoryName, req.HierarchyLevel, req.PhotoURL,
		strings.TrimSpace(req.NIP), strings.TrimSpace(req.Phone), strings.TrimSpace(req.Email), activeInt,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyimpan data struktural")
		return
	}

	req.ID = id
	writeJSON(w, http.StatusCreated, "Data struktural '"+req.FullName+"' berhasil disimpan!", req)
}

func (a *App) UpdateStructuralMember(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var req models.StructuralMember
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data struktural tidak valid")
		return
	}

	req.FullName = strings.TrimSpace(req.FullName)
	req.CategoryName = strings.TrimSpace(req.CategoryName)
	req.PositionTitle = strings.TrimSpace(req.PositionTitle)
	req.PhotoURL = strings.TrimSpace(req.PhotoURL)

	if req.FullName == "" {
		writeError(w, http.StatusBadRequest, "Nama lengkap wajib diisi")
		return
	}
	if req.CategoryName == "" {
		if strings.ToUpper(strings.TrimSpace(req.PositionType)) == "DIREKTUR" {
			req.CategoryName = "Direktur"
		} else {
			req.CategoryName = "Pegawai Admin"
		}
	}
	if req.HierarchyLevel < 1 || req.HierarchyLevel > 6 {
		var catLevel int
		if err := a.DB.QueryRow(a.q(`SELECT hierarchy_level FROM structural_categories WHERE LOWER(name) = LOWER(?)`), req.CategoryName).Scan(&catLevel); err == nil && catLevel >= 1 {
			req.HierarchyLevel = catLevel
		} else if strings.Contains(strings.ToLower(req.CategoryName), "direktur") {
			req.HierarchyLevel = 1
		} else {
			req.HierarchyLevel = 3
		}
	}
	if req.PositionTitle == "" {
		req.PositionTitle = req.CategoryName
	}
	req.PositionType = inferPositionType(req.CategoryName, req.PositionTitle, req.HierarchyLevel)

	activeInt := 1
	if !req.IsActive {
		activeInt = 0
	}

	res, err := a.DB.Exec(
		a.q(`UPDATE structural_members
		 SET full_name = ?, position_type = ?, position_title = ?, category_name = ?, hierarchy_level = ?, photo_url = ?,
		     nip = ?, phone = ?, email = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
		 WHERE id = ?`),
		req.FullName, req.PositionType, req.PositionTitle, req.CategoryName, req.HierarchyLevel, req.PhotoURL,
		strings.TrimSpace(req.NIP), strings.TrimSpace(req.Phone), strings.TrimSpace(req.Email), activeInt, id,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memperbarui data struktural")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Data struktural tidak ditemukan")
		return
	}

	writeJSON(w, http.StatusOK, "Data struktural '"+req.FullName+"' berhasil diperbarui!", nil)
}

func (a *App) DeleteStructuralMember(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	res, err := a.DB.Exec(a.q(`DELETE FROM structural_members WHERE id = ?`), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus data struktural")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Data struktural tidak ditemukan")
		return
	}

	writeJSON(w, http.StatusOK, "Data struktural berhasil dihapus", nil)
}
