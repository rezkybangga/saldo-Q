package handlers

import (
	"database/sql"
	"fmt"
	"net/http"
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
		var defInt int
		if err := rows.Scan(&u.ID, &u.Name, &u.Symbol, &defInt, &u.CreatedAt); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca data satuan")
			return
		}
		u.IsDefault = defInt == 1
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
		writeError(w, http.StatusConflict, "Satuan '"+req.Name+"' sudah tersedia")
		return
	}

	writeJSON(w, http.StatusCreated, "Satuan '"+req.Name+"' berhasil ditambahkan!", models.StockUnit{
		ID:        id,
		Name:      req.Name,
		Symbol:    req.Symbol,
		IsDefault: false,
	})
}

func (a *App) DeleteStockUnit(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	var isDef int
	var name string
	if err := a.DB.QueryRow(a.q(`SELECT is_default, name FROM stock_units WHERE id = ?`), id).Scan(&isDef, &name); err != nil {
		writeError(w, http.StatusNotFound, "Satuan tidak ditemukan")
		return
	}
	if isDef == 1 {
		writeError(w, http.StatusBadRequest, "Satuan bawaan sistem tidak dapat dihapus")
		return
	}
	var used int
	_ = a.DB.QueryRow(a.q(`SELECT COUNT(*) FROM stock_items WHERE unit_name = ?`), name).Scan(&used)
	if used > 0 {
		writeError(w, http.StatusBadRequest, "Satuan masih digunakan oleh data barang stok")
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
	category := strings.TrimSpace(r.URL.Query().Get("category"))

	query := `
		SELECT id, item_code, name, category, unit_name, current_stock, default_price, notes, created_at, updated_at
		FROM stock_items
		WHERE 1=1
	`
	args := []any{}
	if category != "" {
		query += ` AND category = ?`
		args = append(args, category)
	}
	if q != "" {
		query += ` AND (item_code LIKE ? OR name LIKE ? OR category LIKE ? OR notes LIKE ?)`
		like := "%" + q + "%"
		args = append(args, like, like, like, like)
	}
	query += ` ORDER BY id DESC`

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
			writeError(w, http.StatusInternalServerError, "Gagal membaca data barang stok")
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
		writeError(w, http.StatusBadRequest, "Nama barang/material stok wajib diisi")
		return
	}
	if req.Category == "" {
		req.Category = "Hasil Stone Crusher"
	}
	if req.UnitName == "" {
		req.UnitName = "Ton"
	}
	if req.ItemCode == "" {
		req.ItemCode = a.generateCode("stock_items", "item_code", "BRG")
	}

	id, err := a.Store.InsertAndGetID(a.DB, `
		INSERT INTO stock_items (item_code, name, category, unit_name, current_stock, default_price, notes)
		VALUES (?, ?, ?, ?, ?, ?, ?)`,
		req.ItemCode, req.Name, req.Category, req.UnitName, req.CurrentStock, req.DefaultPrice, strings.TrimSpace(req.Notes),
	)
	if err != nil {
		writeError(w, http.StatusConflict, "Gagal menyimpan barang stok (kode barang mungkin duplikat)")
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
		writeError(w, http.StatusBadRequest, "Format data barang stok tidak valid")
		return
	}
	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		writeError(w, http.StatusBadRequest, "Nama barang stok wajib diisi")
		return
	}
	if strings.TrimSpace(req.UnitName) == "" {
		req.UnitName = "Ton"
	}
	if strings.TrimSpace(req.Category) == "" {
		req.Category = "Hasil Stone Crusher"
	}

	res, err := a.DB.Exec(a.q(`
		UPDATE stock_items
		SET name = ?, category = ?, unit_name = ?, default_price = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`),
		req.Name, strings.TrimSpace(req.Category), strings.TrimSpace(req.UnitName), req.DefaultPrice, strings.TrimSpace(req.Notes), id,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memperbarui barang stok")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Barang stok tidak ditemukan")
		return
	}
	writeJSON(w, http.StatusOK, "Data barang stok '"+req.Name+"' berhasil diperbarui!", nil)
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
	mvType := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("movement_type")))
	sourceType := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("source_type")))
	q := strings.TrimSpace(r.URL.Query().Get("q"))

	query := `
		SELECT m.id, m.movement_number, m.stock_item_id, s.name, s.item_code,
		       m.movement_type, m.movement_date, m.quantity, m.unit_name, m.source_type,
		       m.weighbridge_factory, m.weigh_ticket_number, m.gross_weight, m.tare_weight, m.net_weight,
		       COALESCE(m.weigh_photo, ''), m.document_id, COALESCE(d.doc_number, ''),
		       m.reference, m.notes, m.created_at
		FROM stock_movements m
		JOIN stock_items s ON s.id = m.stock_item_id
		LEFT JOIN documents d ON d.id = m.document_id
		WHERE 1=1
	`
	args := []any{}
	if itemID != "" {
		query += ` AND m.stock_item_id = ?`
		args = append(args, itemID)
	}
	if mvType == "IN" || mvType == "OUT" {
		query += ` AND m.movement_type = ?`
		args = append(args, mvType)
	}
	if sourceType != "" {
		query += ` AND m.source_type = ?`
		args = append(args, sourceType)
	}
	if q != "" {
		query += ` AND (m.movement_number LIKE ? OR s.name LIKE ? OR m.weighbridge_factory LIKE ? OR m.weigh_ticket_number LIKE ? OR m.reference LIKE ?)`
		like := "%" + q + "%"
		args = append(args, like, like, like, like, like)
	}
	query += ` ORDER BY m.movement_date DESC, m.id DESC`

	rows, err := a.DB.Query(a.q(query), args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil riwayat pergerakan stok")
		return
	}
	defer rows.Close()

	list := []models.StockMovement{}
	for rows.Next() {
		var m models.StockMovement
		var docID sql.NullInt64
		if err := rows.Scan(
			&m.ID, &m.MovementNumber, &m.StockItemID, &m.StockItemName, &m.StockItemCode,
			&m.MovementType, &m.MovementDate, &m.Quantity, &m.UnitName, &m.SourceType,
			&m.WeighbridgeFactory, &m.WeighTicketNumber, &m.GrossWeight, &m.TareWeight, &m.NetWeight,
			&m.WeighPhoto, &docID, &m.DocumentNumber, &m.Reference, &m.Notes, &m.CreatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca data mutasi stok")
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
	reqContent := strings.ToLower(r.Header.Get("Content-Type"))

	var stockItemID int64
	var mvType, mvDate, unitName, sourceType, weighFactory, weighTicket, reference, notes, weighPhoto string
	var qty, grossW, tareW, netW float64

	if strings.HasPrefix(reqContent, "multipart/form-data") {
		if err := r.ParseMultipartForm(15 << 20); err != nil {
			writeError(w, http.StatusBadRequest, "Data mutasi stok terlalu besar atau tidak valid")
			return
		}
		stockItemID, _ = strconv.ParseInt(strings.TrimSpace(r.FormValue("stock_item_id")), 10, 64)
		mvType = strings.ToUpper(strings.TrimSpace(r.FormValue("movement_type")))
		mvDate = strings.TrimSpace(r.FormValue("movement_date"))
		unitName = strings.TrimSpace(r.FormValue("unit_name"))
		sourceType = strings.ToUpper(strings.TrimSpace(r.FormValue("source_type")))
		weighFactory = strings.TrimSpace(r.FormValue("weighbridge_factory"))
		weighTicket = strings.TrimSpace(r.FormValue("weigh_ticket_number"))
		reference = strings.TrimSpace(r.FormValue("reference"))
		notes = strings.TrimSpace(r.FormValue("notes"))
		qty, _ = strconv.ParseFloat(strings.TrimSpace(r.FormValue("quantity")), 64)
		grossW, _ = strconv.ParseFloat(strings.TrimSpace(r.FormValue("gross_weight")), 64)
		tareW, _ = strconv.ParseFloat(strings.TrimSpace(r.FormValue("tare_weight")), 64)
		netW, _ = strconv.ParseFloat(strings.TrimSpace(r.FormValue("net_weight")), 64)

		if file, header, err := r.FormFile("weigh_photo"); err == nil {
			defer file.Close()
			saved, saveErr := a.saveUploadedImage(file, header, "weighbridge", "weigh", 2*1024*1024)
			if saveErr != nil {
				writeError(w, http.StatusBadRequest, saveErr.Error())
				return
			}
			weighPhoto = saved
		} else {
			weighPhoto = strings.TrimSpace(r.FormValue("weigh_photo_base64"))
		}
	} else {
		var req models.StockMovement
		if err := decodeJSON(r, &req); err != nil {
			writeError(w, http.StatusBadRequest, "Format data mutasi stok tidak valid")
			return
		}
		stockItemID = req.StockItemID
		mvType = strings.ToUpper(strings.TrimSpace(req.MovementType))
		mvDate = strings.TrimSpace(req.MovementDate)
		unitName = strings.TrimSpace(req.UnitName)
		sourceType = strings.ToUpper(strings.TrimSpace(req.SourceType))
		weighFactory = strings.TrimSpace(req.WeighbridgeFactory)
		weighTicket = strings.TrimSpace(req.WeighTicketNumber)
		reference = strings.TrimSpace(req.Reference)
		notes = strings.TrimSpace(req.Notes)
		qty = req.Quantity
		grossW = req.GrossWeight
		tareW = req.TareWeight
		netW = req.NetWeight
		weighPhoto = strings.TrimSpace(req.WeighPhoto)
	}

	if stockItemID <= 0 {
		writeError(w, http.StatusBadRequest, "Pilih barang stok terlebih dahulu")
		return
	}
	if mvType != "IN" && mvType != "OUT" {
		mvType = "IN"
	}
	if mvDate == "" {
		mvDate = time.Now().Format("2006-01-02")
	}
	if sourceType == "" {
		if weighFactory != "" || weighPhoto != "" || grossW > 0 {
			sourceType = "TIMBANGAN"
		} else if mvType == "IN" {
			sourceType = "CRUSHER"
		} else {
			sourceType = "MANUAL"
		}
	}
	if grossW > 0 && netW <= 0 && grossW >= tareW {
		netW = grossW - tareW
	}
	if qty <= 0 && netW > 0 {
		qty = netW
	}
	if qty <= 0 {
		writeError(w, http.StatusBadRequest, "Jumlah (quantity) atau berat neto harus lebih dari 0")
		return
	}

	tx, err := a.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memulai transaksi stok")
		return
	}
	defer tx.Rollback()

	var itemName, defaultUnit string
	var curStock float64
	if err := tx.QueryRow(a.q(`SELECT name, unit_name, current_stock FROM stock_items WHERE id = ?`), stockItemID).
		Scan(&itemName, &defaultUnit, &curStock); err != nil {
		writeError(w, http.StatusNotFound, "Barang stok tidak ditemukan")
		return
	}
	if unitName == "" {
		unitName = defaultUnit
	}

	if mvType == "OUT" && curStock < qty {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("Stok '%s' tidak mencukupi (tersedia %.2f %s)", itemName, curStock, defaultUnit))
		return
	}

	if mvType == "IN" {
		_, err = tx.Exec(a.q(`UPDATE stock_items SET current_stock = current_stock + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`), qty, stockItemID)
	} else {
		_, err = tx.Exec(a.q(`UPDATE stock_items SET current_stock = current_stock - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`), qty, stockItemID)
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memperbarui saldo stok")
		return
	}

	ym := time.Now().Format("200601")
	var cnt int
	_ = tx.QueryRow(a.q(`SELECT COUNT(*) FROM stock_movements WHERE movement_number LIKE ?`), fmt.Sprintf("STK-%s-%%", ym)).Scan(&cnt)
	mvNum := fmt.Sprintf("STK-%s-%04d", ym, cnt+1)
	if randTok, rErr := auth.RandomState(); rErr == nil && len(randTok) >= 4 {
		mvNum = fmt.Sprintf("STK-%s-%04d-%s", ym, cnt+1, strings.ToUpper(randTok[:4]))
	}

	var userID any
	if claims, ok := auth.UserFromContext(r.Context()); ok {
		userID = claims.UserID
	}

	id, err := a.Store.InsertAndGetID(tx, `
		INSERT INTO stock_movements (
			movement_number, stock_item_id, movement_type, movement_date, quantity, unit_name,
			source_type, weighbridge_factory, weigh_ticket_number, gross_weight, tare_weight, net_weight,
			weigh_photo, reference, notes, created_by
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		mvNum, stockItemID, mvType, mvDate, qty, unitName,
		sourceType, weighFactory, weighTicket, grossW, tareW, netW,
		weighPhoto, reference, notes, userID,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mencatat pergerakan stok")
		return
	}

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyimpan transaksi stok")
		return
	}

	actionLabel := "masuk"
	if mvType == "OUT" {
		actionLabel = "keluar"
	}
	writeJSON(w, http.StatusCreated, fmt.Sprintf("Stok %s '%s' (%s) berhasil dicatat!", actionLabel, itemName, mvNum), map[string]any{
		"id":              id,
		"movement_number": mvNum,
	})
}

func (a *App) DeleteStockMovement(w http.ResponseWriter, r *http.Request) {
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

	var stockItemID int64
	var mvType, weighPhoto string
	var qty float64
	if err := tx.QueryRow(a.q(`SELECT stock_item_id, movement_type, quantity, COALESCE(weigh_photo, '') FROM stock_movements WHERE id = ?`), id).
		Scan(&stockItemID, &mvType, &qty, &weighPhoto); err != nil {
		writeError(w, http.StatusNotFound, "Catatan mutasi stok tidak ditemukan")
		return
	}

	if mvType == "IN" {
		_, err = tx.Exec(a.q(`UPDATE stock_items SET current_stock = current_stock - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`), qty, stockItemID)
	} else {
		_, err = tx.Exec(a.q(`UPDATE stock_items SET current_stock = current_stock + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`), qty, stockItemID)
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyesuaikan saldo stok")
		return
	}

	if _, err := tx.Exec(a.q(`DELETE FROM stock_movements WHERE id = ?`), id); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus mutasi stok")
		return
	}
	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyelesaikan penghapusan")
		return
	}

	a.removeLocalUploadFile(weighPhoto, "weighbridge")
	writeJSON(w, http.StatusOK, "Riwayat mutasi stok berhasil dihapus & saldo disesuaikan", nil)
}
