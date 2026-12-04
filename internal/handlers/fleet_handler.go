package handlers

import (
	"database/sql"
	"net/http"
	"strings"
	"time"

	"saldo-q/internal/models"
)

func (a *App) FleetOverview(w http.ResponseWriter, r *http.Request) {
	// 1. Vehicles from company_assets where category = 'Kendaraan'
	vRows, err := a.DB.Query(`
		SELECT id, asset_code, name, COALESCE(plate_number, ''), item_photo, condition_status,
		       COALESCE(dispatch_status, 'STANDBY'), current_driver_id, COALESCE(current_driver_name, ''),
		       COALESCE(current_destination, ''), COALESCE(current_cargo, ''), COALESCE(last_dispatch_at, '')
		FROM company_assets
		WHERE category = 'Kendaraan'
		ORDER BY CASE WHEN COALESCE(dispatch_status, 'STANDBY') = 'DELIVERING' THEN 0 ELSE 1 END, name ASC
	`)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil data armada kendaraan")
		return
	}
	defer vRows.Close()

	vehicles := []models.CompanyAsset{}
	for vRows.Next() {
		var v models.CompanyAsset
		var drvID sql.NullInt64
		if err := vRows.Scan(
			&v.ID, &v.AssetCode, &v.Name, &v.PlateNumber, &v.ItemPhoto, &v.ConditionStatus,
			&v.DispatchStatus, &drvID, &v.CurrentDriverName,
			&v.CurrentDestination, &v.CurrentCargo, &v.LastDispatchAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca data armada")
			return
		}
		if drvID.Valid {
			val := drvID.Int64
			v.CurrentDriverID = &val
		}
		vehicles = append(vehicles, v)
	}

	// 2. Drivers from structural_members (active members, prioritizing PEGAWAI)
	dRows, err := a.DB.Query(`
		SELECT id, full_name, position_type, position_title, phone,
		       COALESCE(duty_status, 'STANDBY'), current_vehicle_id, COALESCE(current_vehicle_plate, ''),
		       COALESCE(current_destination, '')
		FROM structural_members
		WHERE is_active = 1
		ORDER BY CASE WHEN position_type = 'PEGAWAI' THEN 0 ELSE 1 END,
		         CASE WHEN COALESCE(duty_status, 'STANDBY') = 'DELIVERING' THEN 0 ELSE 1 END,
		         full_name ASC
	`)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil data status driver")
		return
	}
	defer dRows.Close()

	drivers := []models.StructuralMember{}
	for dRows.Next() {
		var m models.StructuralMember
		var vehID sql.NullInt64
		if err := dRows.Scan(
			&m.ID, &m.FullName, &m.PositionType, &m.PositionTitle, &m.Phone,
			&m.DutyStatus, &vehID, &m.CurrentVehiclePlate, &m.CurrentDestination,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca data driver")
			return
		}
		if vehID.Valid {
			val := vehID.Int64
			m.CurrentVehicleID = &val
		}
		drivers = append(drivers, m)
	}

	// 3. Recent dispatch logs
	lRows, err := a.DB.Query(`
		SELECT id, asset_id, vehicle_name, plate_number, driver_id, driver_name,
		       destination, cargo_info, reference, status, departed_at, returned_at, notes, created_at
		FROM dispatch_logs
		ORDER BY CASE WHEN status = 'DELIVERING' THEN 0 ELSE 1 END, id DESC
		LIMIT 50
	`)
	logs := []models.DispatchLog{}
	if err == nil {
		defer lRows.Close()
		for lRows.Next() {
			var lg models.DispatchLog
			var drvID sql.NullInt64
			if err := lRows.Scan(
				&lg.ID, &lg.AssetID, &lg.VehicleName, &lg.PlateNumber, &drvID, &lg.DriverName,
				&lg.Destination, &lg.CargoInfo, &lg.Reference, &lg.Status,
				&lg.DepartedAt, &lg.ReturnedAt, &lg.Notes, &lg.CreatedAt,
			); err == nil {
				if drvID.Valid {
					val := drvID.Int64
					lg.DriverID = &val
				}
				logs = append(logs, lg)
			}
		}
	}

	writeJSON(w, http.StatusOK, "", map[string]any{
		"vehicles": vehicles,
		"drivers":  drivers,
		"logs":     logs,
	})
}

func (a *App) DispatchFleet(w http.ResponseWriter, r *http.Request) {
	var req struct {
		AssetID     int64  `json:"asset_id"`
		DriverID    *int64 `json:"driver_id"`
		DriverName  string `json:"driver_name"`
		Destination string `json:"destination"`
		CargoInfo   string `json:"cargo_info"`
		Reference   string `json:"reference"`
		Notes       string `json:"notes"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data pengiriman tidak valid")
		return
	}

	if req.AssetID <= 0 {
		writeError(w, http.StatusBadRequest, "Pilih kendaraan / truk dari Aset Perusahaan terlebih dahulu")
		return
	}
	req.Destination = strings.TrimSpace(req.Destination)
	if req.Destination == "" {
		writeError(w, http.StatusBadRequest, "Tujuan pengiriman wajib diisi")
		return
	}

	var vehicleName, plateNumber, currentStatus string
	if err := a.DB.QueryRow(
		a.q(`SELECT name, COALESCE(plate_number, ''), COALESCE(dispatch_status, 'STANDBY') FROM company_assets WHERE id = ?`),
		req.AssetID,
	).Scan(&vehicleName, &plateNumber, &currentStatus); err != nil {
		writeError(w, http.StatusNotFound, "Kendaraan tidak ditemukan")
		return
	}

	if currentStatus == "DELIVERING" {
		writeError(w, http.StatusBadRequest, "Kendaraan ini sedang berstatus MENGIRIM BARANG. Selesaikan pengiriman sebelumnya terlebih dahulu.")
		return
	}

	driverName := strings.TrimSpace(req.DriverName)
	if req.DriverID != nil && *req.DriverID > 0 {
		var dName, dStatus string
		if err := a.DB.QueryRow(a.q(`SELECT full_name, COALESCE(duty_status, 'STANDBY') FROM structural_members WHERE id = ?`), *req.DriverID).
			Scan(&dName, &dStatus); err != nil {
			writeError(w, http.StatusNotFound, "Data driver tidak ditemukan di Struktural")
			return
		}
		if dStatus == "DELIVERING" {
			writeError(w, http.StatusBadRequest, "Driver '"+dName+"' sedang mengirim barang di armada lain")
			return
		}
		driverName = dName
	}
	if driverName == "" {
		writeError(w, http.StatusBadRequest, "Nama driver wajib dipilih atau diisi")
		return
	}

	nowStr := time.Now().Format("2006-01-02 15:04")
	tx, err := a.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memulai transaksi pengiriman")
		return
	}
	defer tx.Rollback()

	if _, err := tx.Exec(a.q(`
		UPDATE company_assets
		SET dispatch_status = 'DELIVERING', current_driver_id = ?, current_driver_name = ?,
		    current_destination = ?, current_cargo = ?, last_dispatch_at = ?, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`),
		req.DriverID, driverName, req.Destination, strings.TrimSpace(req.CargoInfo), nowStr, req.AssetID,
	); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memperbarui status kendaraan")
		return
	}

	if req.DriverID != nil && *req.DriverID > 0 {
		vehLabel := vehicleName
		if plateNumber != "" {
			vehLabel = plateNumber + " (" + vehicleName + ")"
		}
		if _, err := tx.Exec(a.q(`
			UPDATE structural_members
			SET duty_status = 'DELIVERING', current_vehicle_id = ?, current_vehicle_plate = ?, current_destination = ?, updated_at = CURRENT_TIMESTAMP
			WHERE id = ?`),
			req.AssetID, vehLabel, req.Destination, *req.DriverID,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal memperbarui status driver")
			return
		}
	}

	logID, err := a.Store.InsertAndGetID(tx, `
		INSERT INTO dispatch_logs (asset_id, vehicle_name, plate_number, driver_id, driver_name, destination, cargo_info, reference, status, departed_at, notes)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DELIVERING', ?, ?)`,
		req.AssetID, vehicleName, plateNumber, req.DriverID, driverName,
		req.Destination, strings.TrimSpace(req.CargoInfo), strings.TrimSpace(req.Reference), nowStr, strings.TrimSpace(req.Notes),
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
		label += " [" + plateNumber + "]"
	}
	writeJSON(w, http.StatusOK, "Armada "+label+" & Driver "+driverName+" kini berstatus SEDANG MENGIRIM BARANG!", map[string]any{
		"log_id": logID,
	})
}

func (a *App) ReturnFleetStandby(w http.ResponseWriter, r *http.Request) {
	var req struct {
		AssetID int64  `json:"asset_id"`
		Notes   string `json:"notes"`
	}
	if err := decodeJSON(r, &req); err != nil || req.AssetID <= 0 {
		writeError(w, http.StatusBadRequest, "ID kendaraan tidak valid")
		return
	}

	var vehicleName, plateNumber string
	var driverID sql.NullInt64
	if err := a.DB.QueryRow(a.q(`SELECT name, COALESCE(plate_number, ''), current_driver_id FROM company_assets WHERE id = ?`), req.AssetID).
		Scan(&vehicleName, &plateNumber, &driverID); err != nil {
		writeError(w, http.StatusNotFound, "Kendaraan tidak ditemukan")
		return
	}

	nowStr := time.Now().Format("2006-01-02 15:04")
	tx, err := a.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memulai transaksi")
		return
	}
	defer tx.Rollback()

	_, _ = tx.Exec(a.q(`
		UPDATE company_assets
		SET dispatch_status = 'STANDBY', current_driver_id = NULL, current_driver_name = '',
		    current_destination = '', current_cargo = '', updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`), req.AssetID)

	if driverID.Valid {
		_, _ = tx.Exec(a.q(`
			UPDATE structural_members
			SET duty_status = 'STANDBY', current_vehicle_id = NULL, current_vehicle_plate = '', current_destination = '', updated_at = CURRENT_TIMESTAMP
			WHERE id = ?`), driverID.Int64)
	}
	// Also clear any driver still referencing this vehicle
	_, _ = tx.Exec(a.q(`
		UPDATE structural_members
		SET duty_status = 'STANDBY', current_vehicle_id = NULL, current_vehicle_plate = '', current_destination = '', updated_at = CURRENT_TIMESTAMP
		WHERE current_vehicle_id = ?`), req.AssetID)

	_, _ = tx.Exec(a.q(`
		UPDATE dispatch_logs
		SET status = 'COMPLETED', returned_at = ?
		WHERE asset_id = ? AND status = 'DELIVERING'`), nowStr, req.AssetID)

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengubah status ke Standby")
		return
	}

	writeJSON(w, http.StatusOK, "Armada "+vehicleName+" ("+plateNumber+") & Driver kembali READY STANDBY DI KANTOR!", nil)
}
