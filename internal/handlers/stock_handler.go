package handlers

import (
	"database/sql"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"saldo-q/internal/auth"
	"saldo-q/internal/models"
)

func (a *App) ListStockUnits(w http.ResponseWriter, r *http.Request) {
	rows, err := a.DB.Query(`SELECT id, name, symbol, is_default, created_at FROM stock_units ORDER BY is_default DESC, name ASC`)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil daftar satuan stok")
		return
	}
	defer rows.Close()

	units := []models.StockUnit{}
	for rows.Next() {
		var u models.StockUnit
		var isDef int
		if err := rows.Scan(&u.ID, &u.Name, &u.Symbol, &isDef, &u.CreatedAt); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca satuan stok")
			return
		}
		u.IsDefault = isDef == 1
		units = append(units, u)
	}
	writeJSON(w, http.StatusOK, "", units)
}

func (a *App) CreateStockUnit(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Name   string `json:"name"`
		Symbol string `json:"symbol"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data satuan tidak valid")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	req.Symbol = strings.TrimSpace(req.Symbol)
	if req.Name == "" {
		writeError(w, http.StatusBadRequest, "Nama satuan wajib diisi")
		return
	}
	if req.Symbol == "" {
		req.Symbol = req.Name
	}

	id, err := a.Store.InsertAndGetID(
		a.DB,
		`INSERT INTO stock_units (name, symbol, is_default) VALUES (?, ?, 0)`,
		req.Name, req.Symbol,
	)
	if err != nil {
		writeError(w, http.StatusConflict, "Satuan '"+req.Name+"' sudah ada")
		return
	}

	writeJSON(w, http.StatusCreated, "Satuan '"+req.Name+"' berhasil ditambahkan!", models.StockUnit{
		ID:     id,
		Name:   req.Name,
		Symbol: req.Symbol,
	})
}

func (a *App) DeleteStockUnit(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var isDef int
	if err := a.DB.QueryRow(a.q(`SELECT is_default FROM stock_units WHERE id = ?`), id).Scan(&isDef); err != nil {
		writeError(w, http.StatusNotFound, "Satuan tidak ditemukan")
		return
	}
	if isDef == 1 {
		writeError(w, http.StatusBadRequest, "Satuan bawaan tidak dapat dihapus")
		return
	}

	if _, err := a.DB.Exec(a.q(`DELETE FROM stock_units WHERE id = ?`), id); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus satuan")
		return
	}
	writeJSON(w, http.StatusOK, "Satuan berhasil dihapus", nil)
}

func (a *App) ListStockItems(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	query := `
		SELECT id, item_code, name, category, unit_name, current_stock, default_price, notes, created_at, updated_at
		FROM stock_items
		WHERE 1=1
	`
	args := []any{}
	if q != "" {
		query += ` AND (item_code LIKE ? OR name LIKE ? OR category LIKE ? OR notes LIKE ?)`
		like := "%" + q + "%"
		args = append(args, like, like, like, like)
	}
	query += ` ORDER BY name ASC`

	rows, err := a.DB.Query(a.q(query), args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil data stok barang")
		return
	}
	defer rows.Close()

	list := []models.StockItem{}
	for rows.Next() {
		var it models.StockItem
		if err := rows.Scan(
			&it.ID, &it.ItemCode, &it.Name, &it.Category, &it.UnitName,
			&it.CurrentStock, &it.DefaultPrice, &it.Notes, &it.CreatedAt, &it.UpdatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca data stok barang")
			return
		}
		list = append(list, it)
	}
	writeJSON(w, http.StatusOK, "", list)
}

func (a *App) CreateStockItem(w http.ResponseWriter, r *http.Request) {
	var req models.StockItem
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data barang stok tidak valid")
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	req.Category = strings.TrimSpace(req.Category)
	req.UnitName = strings.TrimSpace(req.UnitName)
	req.ItemCode = strings.TrimSpace(req.ItemCode)

	if req.Name == "" {
		writeError(w, http.StatusBadRequest, "Nama barang/material wajib diisi")
		return
	}
	if req.Category == "" {
		req.Category = "Hasil Stone Crusher"
	}
	if req.UnitName == "" {
		req.UnitName = "Ton"
	}
	if req.ItemCode == "" {
		req.ItemCode = a.generateCode("stock_items", "item_code", "STK")
	}

	id, err := a.Store.InsertAndGetID(a.DB, `
		INSERT INTO stock_items (item_code, name, category, unit_name, current_stock, default_price, notes)
		VALUES (?, ?, ?, ?, ?, ?, ?)`,
		req.ItemCode, req.Name, req.Category, req.UnitName, req.CurrentStock, req.DefaultPrice, strings.TrimSpace(req.Notes),
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Gagal menyimpan master barang stok (kode mungkin duplikat)")
		return
	}

	req.ID = id
	writeJSON(w, http.StatusCreated, "Barang stok '"+req.Name+"' berhasil ditambahkan!", req)
}

func (a *App) UpdateStockItem(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var req models.StockItem
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data tidak valid")
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	req.UnitName = strings.TrimSpace(req.UnitName)
	if req.Name == "" || req.UnitName == "" {
		writeError(w, http.StatusBadRequest, "Nama barang dan satuan wajib diisi")
		return
	}

	res, err := a.DB.Exec(a.q(`
		UPDATE stock_items
		SET name = ?, category = ?, unit_name = ?, default_price = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`),
		req.Name, strings.TrimSpace(req.Category), req.UnitName, req.DefaultPrice, strings.TrimSpace(req.Notes), id,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memperbarui master barang stok")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Barang stok tidak ditemukan")
		return
	}
	writeJSON(w, http.StatusOK, "Barang stok '"+req.Name+"' berhasil diperbarui!", nil)
}

func (a *App) DeleteStockItem(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	res, err := a.DB.Exec(a.q(`DELETE FROM stock_items WHERE id = ?`), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus barang stok")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Barang stok tidak ditemukan")
		return
	}
	writeJSON(w, http.StatusOK, "Barang stok berhasil dihapus", nil)
}

func (a *App) ListStockMovements(w http.ResponseWriter, r *http.Request) {
	itemID := strings.TrimSpace(r.URL.Query().Get("stock_item_id"))
	movType := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("movement_type")))
	q := strings.TrimSpace(r.URL.Query().Get("q"))

	query := `
		SELECT m.id, m.movement_number, m.stock_item_id, s.name, m.movement_type, m.movement_date,
		       m.quantity, m.unit_name, m.source_type, m.weighbridge_factory, m.weigh_ticket_number,
		       m.gross_weight, m.tare_weight, m.net_weight, COALESCE(m.weigh_photo, ''),
		       m.document_id, m.reference, m.notes, m.created_at
		FROM stock_movements m
		JOIN stock_items s ON s.id = m.stock_item_id
		WHERE 1=1
	`
	args := []any{}
	if itemID != "" {
		query += ` AND m.stock_item_id = ?`
		args = append(args, itemID)
	}
	if movType == "IN" || movType == "OUT" {
		query += ` AND m.movement_type = ?`
		args = append(args, movType)
	}
	if q != "" {
		query += ` AND (m.movement_number LIKE ? OR s.name LIKE ? OR m.weighbridge_factory LIKE ? OR m.weigh_ticket_number LIKE ? OR m.reference LIKE ?)`
		like := "%" + q + "%"
		args = append(args, like, like, like, like, like)
	}
	query += ` ORDER BY m.movement_date DESC, m.id DESC`

	rows, err := a.DB.Query(a.q(query), args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil riwayat mutasi stok")
		return
	}
	defer rows.Close()

	list := []models.StockMovement{}
	for rows.Next() {
		var m models.StockMovement
		var docID sql.NullInt64
		if err := rows.Scan(
			&m.ID, &m.MovementNumber, &m.StockItemID, &m.StockItemName, &m.MovementType, &m.MovementDate,
			&m.Quantity, &m.UnitName, &m.SourceType, &m.WeighbridgeFactory, &m.WeighTicketNumber,
			&m.GrossWeight, &m.TareWeight, &m.NetWeight, &m.WeighPhoto,
			&docID, &m.Reference, &m.Notes, &m.CreatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca riwayat mutasi stok")
			return
		}
		if docID.Valid {
			v := docID.Int64
			m.DocumentID = &v
		}
		list = append(list, m)
	}
	writeJSON(w, http.StatusOK, "", list)
}

func (a *App) CreateStockMovement(w http.ResponseWriter, r *http.Request) {
	if err := r.ParseMultipartForm(15 << 20); err != nil {
		writeError(w, http.StatusBadRequest, "Data mutasi stok terlalu besar atau tidak valid")
		return
	}

	stockItemID, _ := strconv.ParseInt(strings.TrimSpace(r.FormValue("stock_item_id")), 10, 64)
	movementType := strings.ToUpper(strings.TrimSpace(r.FormValue("movement_type")))
	movementDate := strings.TrimSpace(r.FormValue("movement_date"))
	unitName := strings.TrimSpace(r.FormValue("unit_name"))
	sourceType := strings.TrimSpace(r.FormValue("source_type"))
	weighFactory := strings.TrimSpace(r.FormValue("weighbridge_factory"))
	weighTicket := strings.TrimSpace(r.FormValue("weigh_ticket_number"))
	reference := strings.TrimSpace(r.FormValue("reference"))
	notes := strings.TrimSpace(r.FormValue("notes"))

	qty, _ := strconv.ParseFloat(strings.TrimSpace(r.FormValue("quantity")), 64)
	gross, _ := strconv.ParseFloat(strings.TrimSpace(r.FormValue("gross_weight")), 64)
	tare, _ := strconv.ParseFloat(strings.TrimSpace(r.FormValue("tare_weight")), 64)
	net, _ := strconv.ParseFloat(strings.TrimSpace(r.FormValue("net_weight")), 64)

	if gross > 0 && tare >= 0 && net <= 0 {
		net = gross - tare
		if net < 0 {
			net = 0
		}
	}
	if qty <= 0 && net > 0 {
		qty = net
	}
	if net <= 0 && qty > 0 {
		net = qty
	}

	if stockItemID <= 0 {
		writeError(w, http.StatusBadRequest, "Barang stok wajib dipilih")
		return
	}
	if movementType != "IN" && movementType != "OUT" {
		movementType = "IN"
	}
	if movementDate == "" {
		movementDate = time.Now().Format("2006-01-02")
	}
	if qty <= 0 {
		writeError(w, http.StatusBadRequest, "Jumlah stok masuk/keluar harus lebih dari 0")
		return
	}
	if sourceType == "" {
		if movementType == "IN" {
			sourceType = "STONE_CRUSHER"
		} else {
			sourceType = "MANUAL_OUT"
		}
	}

	var itemUnit string
	var currentStock float64
	var itemName string
	if err := a.DB.QueryRow(a.q(`SELECT name, unit_name, current_stock FROM stock_items WHERE id = ?`), stockItemID).
		Scan(&itemName, &itemUnit, &currentStock); err != nil {
		writeError(w, http.StatusNotFound, "Barang stok tidak ditemukan")
		return
	}
	if unitName == "" {
		unitName = itemUnit
	}

	var weighPhotoPath string
	if file, header, err := r.FormFile("weigh_photo"); err == nil {
		defer file.Close()
		saved, err := a.saveAssetImage(file, header)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		weighPhotoPath = saved
	}

	var userID any
	if claims, ok := auth.UserFromContext(r.Context()); ok {
		userID = claims.UserID
	}

	movNum := a.generateCode("stock_movements", "movement_number", "STK-"+movementType)

	tx, err := a.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memulai transaksi stok")
		return
	}
	defer tx.Rollback()

	movID, err := a.Store.InsertAndGetID(tx, `
		INSERT INTO stock_movements (
			movement_number, stock_item_id, movement_type, movement_date, quantity, unit_name,
			source_type, weighbridge_factory, weigh_ticket_number, gross_weight, tare_weight, net_weight,
			weigh_photo, reference, notes, created_by
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		movNum, stockItemID, movementType, movementDate, qty, unitName,
		sourceType, weighFactory, weighTicket, gross, tare, net,
		weighPhotoPath, reference, notes, userID,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyimpan riwayat stok")
		return
	}

	delta := qty
	if movementType == "OUT" {
		delta = -qty
	}
	if _, err := tx.Exec(a.q(`UPDATE stock_items SET current_stock = current_stock + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`), delta, stockItemID); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memperbarui saldo stok")
		return
	}

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyimpan transaksi stok")
		return
	}

	label := "Stok masuk"
	if movementType == "OUT" {
		label = "Stok keluar"
	}
	writeJSON(w, http.StatusCreated, label+" "+itemName+" ("+movNum+") berhasil dicatat!", map[string]any{
		"id":              movID,
		"movement_number": movNum,
	})
}

func (a *App) DeleteStockMovement(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var stockItemID int64
	var movType, weighPhoto string
	var qty float64
	if err := a.DB.QueryRow(a.q(`SELECT stock_item_id, movement_type, quantity, COALESCE(weigh_photo, '') FROM stock_movements WHERE id = ?`), id).
		Scan(&stockItemID, &movType, &qty, &weighPhoto); err != nil {
		writeError(w, http.StatusNotFound, "Riwayat stok tidak ditemukan")
		return
	}

	tx, err := a.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memulai transaksi")
		return
	}
	defer tx.Rollback()

	if _, err := tx.Exec(a.q(`DELETE FROM stock_movements WHERE id = ?`), id); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus riwayat stok")
		return
	}

	reverseDelta := -qty
	if movType == "OUT" {
		reverseDelta = qty
	}
	_, _ = tx.Exec(a.q(`UPDATE stock_items SET current_stock = current_stock + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`), reverseDelta, stockItemID)

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal membatalkan mutasi stok")
		return
	}

	if strings.HasPrefix(weighPhoto, "/uploads/") {
		name := filepath.Base(weighPhoto)
		if name != "" && name != "." {
			_ = os.Remove(filepath.Join(a.Cfg.UploadDir, "assets", name))
		}
	}

	writeJSON(w, http.StatusOK, "Riwayat stok berhasil dihapus dan saldo stok disesuaikan kembali", nil)
}
