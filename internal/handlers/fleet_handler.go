package handlers

import (
	"database/sql"
	"fmt"
	"net/http"
	"strings"
	"time"

	"saldo-q/internal/models"
)

func (a *App) GetFleetOverview(w http.ResponseWriter, r *http.Request) {
	// Load vehicles (category Kendaraan or has plate_number or name mentions truk)
	vRows, err := a.DB.Query(`
		SELECT id, asset_code, name, category, specifications, quantity, unit_value, total_value,
		       purchase_date, condition_status, location, completeness_notes, item_photo,
		       COALESCE(plate_number, ''), COALESCE(plate_photo, ''),
		       COALESCE(dispatch_status, 'STANDBY'), current_driver_id, COALESCE(current_driver_name, ''),
		       COALESCE(current_destination, ''), COALESCE(current_cargo, ''), COALESCE(last_dispatch_at, ''),
		       created_at, updated_at
		FROM company_assets
		WHERE LOWER(category) = 'kendaraan'
		   OR COALESCE(plate_number, '') <> ''
		   OR LOWER(name) LIKE '%truk%'
		   OR LOWER(name) LIKE '%truck%'
		   OR LOWER(name) LIKE '%dump%'
		ORDER BY CASE WHEN COALESCE(dispatch_status, 'STANDBY') = 'DELIVERING' THEN 0 ELSE 1 END, id DESC
	`)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil data armada truk")
		return
	}
	defer vRows.Close()

	vehicles := []models.CompanyAsset{}
	for vRows.Next() {
		var it models.CompanyAsset
		var drvID sql.NullInt64
		if err := vRows.Scan(
			&it.ID, &it.AssetCode, &it.Name, &it.Category, &it.Specifications,
			&it.Quantity, &it.UnitValue, &it.TotalValue, &it.PurchaseDate,
			&it.ConditionStatus, &it.Location, &it.CompletenessNotes, &it.ItemPhoto,
			&it.PlateNumber, &it.PlatePhoto,
			&it.DispatchStatus, &drvID, &it.CurrentDriverName,
			&it.CurrentDestination, &it.CurrentCargo, &it.LastDispatchAt,
			&it.CreatedAt, &it.UpdatedAt,
		); err == nil {
			if drvID.Valid {
				v := drvID.Int64
				it.CurrentDriverID = &v
			}
			vehicles = append(vehicles, it)
		}
	}

	// Load ONLY active drivers (kategori/jabatan Driver / Sopir / Supir)
	dRows, err := a.DB.Query(`
		SELECT id, full_name, position_type, position_title,
		       COALESCE(category_name, ''), COALESCE(hierarchy_level, 5), COALESCE(photo_url, ''),
		       nip, phone, email, is_active,
		       COALESCE(duty_status, 'STANDBY'), current_vehicle_id, COALESCE(current_vehicle_plate, ''),
		       COALESCE(current_destination, ''), created_at, updated_at
		FROM structural_members
		WHERE is_active = 1
		  AND (
		    LOWER(COALESCE(category_name, '')) LIKE '%driver%'
		    OR LOWER(COALESCE(category_name, '')) LIKE '%sopir%'
		    OR LOWER(COALESCE(category_name, '')) LIKE '%supir%'
		    OR LOWER(COALESCE(position_title, '')) LIKE '%driver%'
		    OR LOWER(COALESCE(position_title, '')) LIKE '%sopir%'
		    OR LOWER(COALESCE(position_title, '')) LIKE '%supir%'
		  )
		ORDER BY CASE WHEN COALESCE(duty_status, 'STANDBY') = 'DELIVERING' THEN 0 ELSE 1 END, full_name ASC
	`)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil data driver")
		return
	}
	defer dRows.Close()

	drivers := []models.StructuralMember{}
	for dRows.Next() {
		var m models.StructuralMember
		var activeInt int
		var vehID sql.NullInt64
		if err := dRows.Scan(
			&m.ID, &m.FullName, &m.PositionType, &m.PositionTitle,
			&m.CategoryName, &m.HierarchyLevel, &m.PhotoURL,
			&m.NIP, &m.Phone, &m.Email, &activeInt,
			&m.DutyStatus, &vehID, &m.CurrentVehiclePlate, &m.CurrentDestination,
			&m.CreatedAt, &m.UpdatedAt,
		); err == nil {
			m.IsActive = activeInt == 1
			if vehID.Valid {
				v := vehID.Int64
				m.CurrentVehicleID = &v
			}
			drivers = append(drivers, m)
		}
	}

	// Load dispatch logs
	lRows, err := a.DB.Query(`
		SELECT id, asset_id, vehicle_name, plate_number, driver_id, driver_name,
		       destination, cargo_info, reference, status, departed_at, returned_at, notes, created_at
		FROM dispatch_logs
		ORDER BY CASE WHEN status = 'DELIVERING' THEN 0 ELSE 1 END, id DESC
		LIMIT 100
	`)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil riwayat pengiriman")
		return
	}
	defer lRows.Close()

	logs := []models.DispatchLog{}
	for lRows.Next() {
		var l models.DispatchLog
		var drvID sql.NullInt64
		if err := lRows.Scan(
			&l.ID, &l.AssetID, &l.VehicleName, &l.PlateNumber, &drvID, &l.DriverName,
			&l.Destination, &l.CargoInfo, &l.Reference, &l.Status, &l.DepartedAt, &l.ReturnedAt,
			&l.Notes, &l.CreatedAt,
		); err == nil {
			if drvID.Valid {
				v := drvID.Int64
				l.DriverID = &v
			}
			logs = append(logs, l)
		}
	}

	writeJSON(w, http.StatusOK, "", map[string]any{
		"vehicles": vehicles,
		"drivers":  drivers,
		"logs":     logs,
	})
}

func (a *App) CreateDispatch(w http.ResponseWriter, r *http.Request) {
	var req struct {
		AssetID     int64  `json:"asset_id"`
		DriverID    *int64 `json:"driver_id"`
		DriverName  string `json:"driver_name"`
		Destination string `json:"destination"`
		CargoInfo   string `json:"cargo_info"`
		Reference   string `json:"reference"`
		DepartedAt  string `json:"departed_at"`
		Notes       string `json:"notes"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data pengiriman tidak valid")
		return
	}

	req.Destination = strings.TrimSpace(req.Destination)
	req.DriverName = strings.TrimSpace(req.DriverName)
	req.CargoInfo = strings.TrimSpace(req.CargoInfo)
	req.Reference = strings.TrimSpace(req.Reference)
	req.Notes = strings.TrimSpace(req.Notes)

	if req.AssetID <= 0 || req.Destination == "" {
		writeError(w, http.StatusBadRequest, "Pilih armada truk dan isi tujuan pengiriman")
		return
	}
	if req.DepartedAt == "" {
		req.DepartedAt = time.Now().Format("2006-01-02 15:04")
	}

	tx, err := a.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memulai transaksi pengiriman")
		return
	}
	defer tx.Rollback()

	var vehicleName, plateNumber string
	if err := tx.QueryRow(a.q(`SELECT name, COALESCE(plate_number, '') FROM company_assets WHERE id = ?`), req.AssetID).
		Scan(&vehicleName, &plateNumber); err != nil {
		writeError(w, http.StatusNotFound, "Aset kendaraan/truk tidak ditemukan")
		return
	}

	if req.DriverID != nil && *req.DriverID > 0 {
		var dName string
		if err := tx.QueryRow(a.q(`SELECT full_name FROM structural_members WHERE id = ?`), *req.DriverID).Scan(&dName); err == nil {
			req.DriverName = dName
		}
	}
	if req.DriverName == "" {
		writeError(w, http.StatusBadRequest, "Pilih atau isi nama driver pengiriman")
		return
	}

	if _, err := tx.Exec(a.q(`
		UPDATE company_assets
		SET dispatch_status = 'DELIVERING',
		    current_driver_id = ?,
		    current_driver_name = ?,
		    current_destination = ?,
		    current_cargo = ?,
		    last_dispatch_at = ?,
		    updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`),
		req.DriverID, req.DriverName, req.Destination, req.CargoInfo, req.DepartedAt, req.AssetID,
	); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memperbarui status truk")
		return
	}

	if req.DriverID != nil && *req.DriverID > 0 {
		plateOrName := plateNumber
		if plateOrName == "" {
			plateOrName = vehicleName
		}
		_, _ = tx.Exec(a.q(`
			UPDATE structural_members
			SET duty_status = 'DELIVERING',
			    current_vehicle_id = ?,
			    current_vehicle_plate = ?,
			    current_destination = ?,
			    updated_at = CURRENT_TIMESTAMP
			WHERE id = ?`),
			req.AssetID, plateOrName, req.Destination, *req.DriverID,
		)
	}

	logID, err := a.Store.InsertAndGetID(tx, `
		INSERT INTO dispatch_logs (
			asset_id, vehicle_name, plate_number, driver_id, driver_name,
			destination, cargo_info, reference, status, departed_at, notes
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DELIVERING', ?, ?)`,
		req.AssetID, vehicleName, plateNumber, req.DriverID, req.DriverName,
		req.Destination, req.CargoInfo, req.Reference, req.DepartedAt, req.Notes,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mencatat log pengiriman")
		return
	}

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyimpan status pengiriman")
		return
	}

	label := vehicleName
	if plateNumber != "" {
		label = fmt.Sprintf("%s (%s)", vehicleName, plateNumber)
	}
	writeJSON(w, http.StatusCreated, fmt.Sprintf("Truk %s & Driver %s berstatus MENGIRIM BARANG!", label, req.DriverName), map[string]any{"id": logID})
}

func (a *App) CompleteDispatch(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	tx, err := a.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memulai transaksi")
		return
	}
	defer tx.Rollback()

	var assetID int64
	var driverID sql.NullInt64
	if err := tx.QueryRow(a.q(`SELECT asset_id, driver_id FROM dispatch_logs WHERE id = ?`), id).Scan(&assetID, &driverID); err != nil {
		writeError(w, http.StatusNotFound, "Log pengiriman tidak ditemukan")
		return
	}

	nowStr := time.Now().Format("2006-01-02 15:04")
	if _, err := tx.Exec(a.q(`UPDATE dispatch_logs SET status = 'COMPLETED', returned_at = ? WHERE id = ?`), nowStr, id); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyelesaikan pengiriman")
		return
	}

	_, _ = tx.Exec(a.q(`
		UPDATE company_assets
		SET dispatch_status = 'STANDBY',
		    current_driver_id = NULL,
		    current_driver_name = '',
		    current_destination = '',
		    current_cargo = '',
		    updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`), assetID)

	if driverID.Valid {
		_, _ = tx.Exec(a.q(`
			UPDATE structural_members
			SET duty_status = 'STANDBY',
			    current_vehicle_id = NULL,
			    current_vehicle_plate = '',
			    current_destination = '',
			    updated_at = CURRENT_TIMESTAMP
			WHERE id = ?`), driverID.Int64)
	}

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyimpan penyelesaian pengiriman")
		return
	}

	writeJSON(w, http.StatusOK, "Pengiriman selesai — Truk & Driver kembali STANDBY di kantor!", nil)
}

func (a *App) UpdateVehicleFleetStatus(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	var req struct {
		Status      string `json:"status"`
		Destination string `json:"destination"`
		DriverName  string `json:"driver_name"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data status tidak valid")
		return
	}
	status := strings.ToUpper(strings.TrimSpace(req.Status))
	if status != "STANDBY" && status != "DELIVERING" {
		writeError(w, http.StatusBadRequest, "Status harus STANDBY atau DELIVERING")
		return
	}

	tx, err := a.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memulai transaksi")
		return
	}
	defer tx.Rollback()

	if status == "STANDBY" {
		nowStr := time.Now().Format("2006-01-02 15:04")
		_, _ = tx.Exec(a.q(`UPDATE dispatch_logs SET status = 'COMPLETED', returned_at = ? WHERE asset_id = ? AND status = 'DELIVERING'`), nowStr, id)
		_, _ = tx.Exec(a.q(`UPDATE structural_members SET duty_status = 'STANDBY', current_vehicle_id = NULL, current_vehicle_plate = '', current_destination = '' WHERE current_vehicle_id = ?`), id)
		_, err = tx.Exec(a.q(`UPDATE company_assets SET dispatch_status = 'STANDBY', current_driver_id = NULL, current_driver_name = '', current_destination = '', current_cargo = '', updated_at = CURRENT_TIMESTAMP WHERE id = ?`), id)
	} else {
		_, err = tx.Exec(a.q(`UPDATE company_assets SET dispatch_status = 'DELIVERING', current_driver_name = ?, current_destination = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`),
			strings.TrimSpace(req.DriverName), strings.TrimSpace(req.Destination), id)
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengubah status truk")
		return
	}
	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyimpan status truk")
		return
	}
	writeJSON(w, http.StatusOK, "Status truk diperbarui menjadi "+status, nil)
}

func (a *App) UpdateDriverDutyStatus(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	var req struct {
		Status      string `json:"status"`
		Destination string `json:"destination"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data status driver tidak valid")
		return
	}
	status := strings.ToUpper(strings.TrimSpace(req.Status))
	if status != "STANDBY" && status != "DELIVERING" {
		writeError(w, http.StatusBadRequest, "Status harus STANDBY atau DELIVERING")
		return
	}

	if status == "STANDBY" {
		_, err = a.DB.Exec(a.q(`UPDATE structural_members SET duty_status = 'STANDBY', current_vehicle_id = NULL, current_vehicle_plate = '', current_destination = '', updated_at = CURRENT_TIMESTAMP WHERE id = ?`), id)
	} else {
		_, err = a.DB.Exec(a.q(`UPDATE structural_members SET duty_status = 'DELIVERING', current_destination = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`), strings.TrimSpace(req.Destination), id)
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengubah status driver")
		return
	}
	writeJSON(w, http.StatusOK, "Status driver diperbarui menjadi "+status, nil)
}

func (a *App) DeleteDispatch(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	tx, err := a.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memulai transaksi")
		return
	}
	defer tx.Rollback()

	var assetID int64
	var driverID sql.NullInt64
	var status string
	if err := tx.QueryRow(a.q(`SELECT asset_id, driver_id, status FROM dispatch_logs WHERE id = ?`), id).Scan(&assetID, &driverID, &status); err != nil {
		writeError(w, http.StatusNotFound, "Log pengiriman tidak ditemukan")
		return
	}

	if status == "DELIVERING" {
		_, _ = tx.Exec(a.q(`UPDATE company_assets SET dispatch_status = 'STANDBY', current_driver_id = NULL, current_driver_name = '', current_destination = '', current_cargo = '' WHERE id = ?`), assetID)
		if driverID.Valid {
			_, _ = tx.Exec(a.q(`UPDATE structural_members SET duty_status = 'STANDBY', current_vehicle_id = NULL, current_vehicle_plate = '', current_destination = '' WHERE id = ?`), driverID.Int64)
		}
	}

	if _, err := tx.Exec(a.q(`DELETE FROM dispatch_logs WHERE id = ?`), id); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus log pengiriman")
		return
	}
	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyelesaikan penghapusan log")
		return
	}
	writeJSON(w, http.StatusOK, "Riwayat pengiriman berhasil dihapus", nil)
}
