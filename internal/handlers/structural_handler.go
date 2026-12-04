package handlers

import (
	"database/sql"
	"net/http"
	"strings"

	"saldo-q/internal/models"
)

func (a *App) ListStructuralMembers(w http.ResponseWriter, r *http.Request) {
	posType := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("position_type")))
	activeOnly := strings.TrimSpace(r.URL.Query().Get("active_only"))

	query := `
		SELECT id, full_name, position_type, position_title, nip, phone, email, is_active,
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
	if activeOnly == "1" || activeOnly == "true" {
		query += ` AND is_active = 1`
	}
	query += ` ORDER BY CASE WHEN position_type = 'DIREKTUR' THEN 0 ELSE 1 END, full_name ASC`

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
			&m.NIP, &m.Phone, &m.Email, &activeInt,
			&m.DutyStatus, &vehID, &m.CurrentVehiclePlate, &m.CurrentDestination,
			&m.CreatedAt, &m.UpdatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca data struktural")
			return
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
	req.PositionType = strings.ToUpper(strings.TrimSpace(req.PositionType))
	req.PositionTitle = strings.TrimSpace(req.PositionTitle)

	if req.FullName == "" {
		writeError(w, http.StatusBadRequest, "Nama direktur / pegawai wajib diisi")
		return
	}
	if req.PositionType != "DIREKTUR" && req.PositionType != "PEGAWAI" {
		writeError(w, http.StatusBadRequest, "Kategori struktural harus DIREKTUR atau PEGAWAI")
		return
	}
	if req.PositionTitle == "" {
		if req.PositionType == "DIREKTUR" {
			req.PositionTitle = "Direktur"
		} else {
			req.PositionTitle = "Pegawai"
		}
	}

	activeInt := 1
	if !req.IsActive {
		activeInt = 0
	}

	id, err := a.Store.InsertAndGetID(
		a.DB,
		`INSERT INTO structural_members (full_name, position_type, position_title, nip, phone, email, is_active)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		req.FullName, req.PositionType, req.PositionTitle,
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
	req.PositionType = strings.ToUpper(strings.TrimSpace(req.PositionType))
	req.PositionTitle = strings.TrimSpace(req.PositionTitle)

	if req.FullName == "" || (req.PositionType != "DIREKTUR" && req.PositionType != "PEGAWAI") {
		writeError(w, http.StatusBadRequest, "Nama lengkap dan jenis jabatan (DIREKTUR / PEGAWAI) wajib diisi")
		return
	}
	if req.PositionTitle == "" {
		if req.PositionType == "DIREKTUR" {
			req.PositionTitle = "Direktur"
		} else {
			req.PositionTitle = "Pegawai"
		}
	}

	activeInt := 1
	if !req.IsActive {
		activeInt = 0
	}

	res, err := a.DB.Exec(
		a.q(`UPDATE structural_members
		 SET full_name = ?, position_type = ?, position_title = ?, nip = ?, phone = ?, email = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
		 WHERE id = ?`),
		req.FullName, req.PositionType, req.PositionTitle,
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
