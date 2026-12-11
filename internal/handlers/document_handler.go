package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"strings"
	"time"

	"saldo-q/internal/auth"
	"saldo-q/internal/models"
)

func decodeWeighingRecords(raw string) []models.WeighingRecord {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return []models.WeighingRecord{}
	}
	var list []models.WeighingRecord
	if err := json.Unmarshal([]byte(raw), &list); err != nil || list == nil {
		return []models.WeighingRecord{}
	}
	return list
}

func encodeWeighingRecords(records []models.WeighingRecord) string {
	clean := []models.WeighingRecord{}
	for _, r := range records {
		if strings.TrimSpace(r.Tanggal) == "" && strings.TrimSpace(r.JenisBarang) == "" && strings.TrimSpace(r.NoRecord) == "" && r.Netto <= 0 {
			continue
		}
		if r.Unit == "" {
			r.Unit = "Ton"
		}
		if r.Netto > 0 && r.Price > 0 {
			r.SubTotal = math.Round(r.Netto * r.Price)
		}
		clean = append(clean, r)
	}
	b, err := json.Marshal(clean)
	if err != nil {
		return "[]"
	}
	return string(b)
}

func (a *App) ListDocuments(w http.ResponseWriter, r *http.Request) {
	docType := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("doc_type")))
	status := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("status")))
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	startDate := strings.TrimSpace(r.URL.Query().Get("start_date"))
	endDate := strings.TrimSpace(r.URL.Query().Get("end_date"))

	query := `
		SELECT id, doc_type, doc_number, doc_date, due_date, contact_id,
		       recipient_name, recipient_address, recipient_phone,
		       COALESCE(purchaser_name, ''), COALESCE(seller_name, ''), status,
		       subtotal, COALESCE(dp1, 0), COALESCE(dp2, 0), discount, tax_percent, tax_amount, total,
		       payment_method, purpose, notes, signed_by, signed_title, accounting_tx_id,
		       COALESCE(weighing_records_json, '[]'), created_at, updated_at
		FROM documents
		WHERE 1=1
	`
	args := []any{}
	if docType != "" {
		query += ` AND doc_type = ?`
		args = append(args, docType)
	}
	if status != "" {
		query += ` AND status = ?`
		args = append(args, status)
	}
	if startDate != "" {
		query += ` AND doc_date >= ?`
		args = append(args, startDate)
	}
	if endDate != "" {
		query += ` AND doc_date <= ?`
		args = append(args, endDate)
	}
	if q != "" {
		query += ` AND (doc_number LIKE ? OR recipient_name LIKE ? OR purpose LIKE ?)`
		like := "%" + q + "%"
		args = append(args, like, like, like)
	}
	query += ` ORDER BY doc_date DESC, id DESC`

	rows, err := a.DB.Query(a.q(query), args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil data dokumen")
		return
	}
	defer rows.Close()

	docs := []models.Document{}
	for rows.Next() {
		var d models.Document
		var cid, txid sql.NullInt64
		var weighJSON string
		if err := rows.Scan(
			&d.ID, &d.DocType, &d.DocNumber, &d.DocDate, &d.DueDate, &cid,
			&d.RecipientName, &d.RecipientAddress, &d.RecipientPhone,
			&d.PurchaserName, &d.SellerName, &d.Status,
			&d.Subtotal, &d.DP1, &d.DP2, &d.Discount, &d.TaxPercent, &d.TaxAmount, &d.Total,
			&d.PaymentMethod, &d.Purpose, &d.Notes, &d.SignedBy, &d.SignedTitle, &txid,
			&weighJSON, &d.CreatedAt, &d.UpdatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca data dokumen")
			return
		}
		if cid.Valid {
			v := cid.Int64
			d.ContactID = &v
		}
		if txid.Valid {
			v := txid.Int64
			d.AccountingTxID = &v
		}
		d.Items = a.loadDocumentItems(d.ID)
		d.WeighingRecords = decodeWeighingRecords(weighJSON)
		docs = append(docs, d)
	}

	writeJSON(w, http.StatusOK, "", docs)
}

func (a *App) GetDocument(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var d models.Document
	var cid, txid sql.NullInt64
	var weighJSON string
	err = a.DB.QueryRow(a.q(`
		SELECT id, doc_type, doc_number, doc_date, due_date, contact_id,
		       recipient_name, recipient_address, recipient_phone,
		       COALESCE(purchaser_name, ''), COALESCE(seller_name, ''), status,
		       subtotal, COALESCE(dp1, 0), COALESCE(dp2, 0), discount, tax_percent, tax_amount, total,
		       payment_method, purpose, notes, signed_by, signed_title, accounting_tx_id,
		       COALESCE(weighing_records_json, '[]'), created_at, updated_at
		FROM documents WHERE id = ?
	`), id).Scan(
		&d.ID, &d.DocType, &d.DocNumber, &d.DocDate, &d.DueDate, &cid,
		&d.RecipientName, &d.RecipientAddress, &d.RecipientPhone,
		&d.PurchaserName, &d.SellerName, &d.Status,
		&d.Subtotal, &d.DP1, &d.DP2, &d.Discount, &d.TaxPercent, &d.TaxAmount, &d.Total,
		&d.PaymentMethod, &d.Purpose, &d.Notes, &d.SignedBy, &d.SignedTitle, &txid,
		&weighJSON, &d.CreatedAt, &d.UpdatedAt,
	)
	if err != nil {
		writeError(w, http.StatusNotFound, "Dokumen tidak ditemukan")
		return
	}
	if cid.Valid {
		v := cid.Int64
		d.ContactID = &v
	}
	if txid.Valid {
		v := txid.Int64
		d.AccountingTxID = &v
	}
	d.Items = a.loadDocumentItems(d.ID)
	d.WeighingRecords = decodeWeighingRecords(weighJSON)
	writeJSON(w, http.StatusOK, "", d)
}

func (a *App) CreateDocument(w http.ResponseWriter, r *http.Request) {
	var req models.Document
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data dokumen tidak valid")
		return
	}

	req.DocType = strings.ToUpper(strings.TrimSpace(req.DocType))
	req.RecipientName = strings.TrimSpace(req.RecipientName)
	if req.DocType != "NOTA" && req.DocType != "INVOICE" && req.DocType != "KWITANSI" {
		writeError(w, http.StatusBadRequest, "Tipe dokumen harus NOTA, INVOICE, atau KWITANSI")
		return
	}
	if req.RecipientName == "" {
		writeError(w, http.StatusBadRequest, "Nama penerima/pelanggan wajib diisi")
		return
	}
	if req.DocDate == "" {
		req.DocDate = time.Now().Format("2006-01-02")
	}
	if req.Status == "" {
		req.Status = "TERKIRIM"
	}

	prefix := map[string]string{
		"NOTA":     "NOT",
		"INVOICE":  "INV",
		"KWITANSI": "KWT",
	}[req.DocType]

	if strings.TrimSpace(req.DocNumber) == "" {
		req.DocNumber = a.generateCode("documents", "doc_number", prefix)
	}

	computeDocumentTotals(&req)
	if req.Total <= 0 {
		writeError(w, http.StatusBadRequest, "Total nominal dokumen harus lebih dari 0")
		return
	}

	tx, err := a.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memulai transaksi database")
		return
	}
	defer tx.Rollback()

	weighJSON := encodeWeighingRecords(req.WeighingRecords)

	docID, err := a.Store.InsertAndGetID(tx, `
		INSERT INTO documents (
			doc_type, doc_number, doc_date, due_date, contact_id,
			recipient_name, recipient_address, recipient_phone,
			purchaser_name, seller_name, status,
			subtotal, dp1, dp2, discount, tax_percent, tax_amount, total,
			payment_method, purpose, notes, signed_by, signed_title, weighing_records_json
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		req.DocType, strings.TrimSpace(req.DocNumber), req.DocDate, req.DueDate, req.ContactID,
		req.RecipientName, req.RecipientAddress, req.RecipientPhone,
		strings.TrimSpace(req.PurchaserName), strings.TrimSpace(req.SellerName), req.Status,
		req.Subtotal, req.DP1, req.DP2, req.Discount, req.TaxPercent, req.TaxAmount, req.Total,
		req.PaymentMethod, req.Purpose, req.Notes, req.SignedBy, req.SignedTitle, weighJSON,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Gagal menyimpan dokumen (nomor mungkin duplikat)")
		return
	}

	for _, it := range req.Items {
		if strings.TrimSpace(it.ItemName) == "" {
			continue
		}
		lineTotal := math.Round(it.Qty * it.UnitPrice)
		if it.Unit == "" {
			it.Unit = "Ton"
		}
		_, err := tx.Exec(a.q(`
			INSERT INTO document_items (document_id, stock_item_id, item_date, item_name, qty, unit, unit_price, total_price, description)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`),
			docID, it.StockItemID, strings.TrimSpace(it.ItemDate), it.ItemName, it.Qty, it.Unit, it.UnitPrice, lineTotal, it.Description,
		)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal menyimpan item dokumen")
			return
		}
		if err := a.applyDocumentItemStockOut(tx, docID, req.DocType, req.DocNumber, req.DocDate, req.Status, req.RecipientName, it, r); err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
	}

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyimpan perubahan dokumen")
		return
	}

	req.ID = docID
	writeJSON(w, http.StatusCreated, fmt.Sprintf("%s %s berhasil dibuat!", req.DocType, req.DocNumber), req)
}

func (a *App) UpdateDocument(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var req models.Document
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data dokumen tidak valid")
		return
	}
	req.DocType = strings.ToUpper(strings.TrimSpace(req.DocType))
	req.RecipientName = strings.TrimSpace(req.RecipientName)
	if req.RecipientName == "" {
		writeError(w, http.StatusBadRequest, "Nama penerima wajib diisi")
		return
	}

	computeDocumentTotals(&req)

	tx, err := a.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memulai transaksi database")
		return
	}
	defer tx.Rollback()

	weighJSON := encodeWeighingRecords(req.WeighingRecords)

	res, err := tx.Exec(a.q(`
		UPDATE documents SET
			doc_number = CASE WHEN ? <> '' THEN ? ELSE doc_number END,
			doc_date = ?, due_date = ?, contact_id = ?,
			recipient_name = ?, recipient_address = ?, recipient_phone = ?,
			purchaser_name = ?, seller_name = ?, status = ?,
			subtotal = ?, dp1 = ?, dp2 = ?, discount = ?, tax_percent = ?, tax_amount = ?, total = ?,
			payment_method = ?, purpose = ?, notes = ?, signed_by = ?, signed_title = ?,
			weighing_records_json = ?,
			updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`),
		strings.TrimSpace(req.DocNumber), strings.TrimSpace(req.DocNumber),
		req.DocDate, req.DueDate, req.ContactID,
		req.RecipientName, req.RecipientAddress, req.RecipientPhone,
		strings.TrimSpace(req.PurchaserName), strings.TrimSpace(req.SellerName), req.Status,
		req.Subtotal, req.DP1, req.DP2, req.Discount, req.TaxPercent, req.TaxAmount, req.Total,
		req.PaymentMethod, req.Purpose, req.Notes, req.SignedBy, req.SignedTitle, weighJSON, id,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Gagal memperbarui dokumen")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Dokumen tidak ditemukan")
		return
	}

	if err := a.revertDocumentStock(tx, id); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyesuaikan stok dokumen sebelumnya")
		return
	}

	_, _ = tx.Exec(a.q(`DELETE FROM document_items WHERE document_id = ?`), id)
	for _, it := range req.Items {
		if strings.TrimSpace(it.ItemName) == "" {
			continue
		}
		lineTotal := math.Round(it.Qty * it.UnitPrice)
		if it.Unit == "" {
			it.Unit = "Ton"
		}
		if _, err := tx.Exec(a.q(`
			INSERT INTO document_items (document_id, stock_item_id, item_date, item_name, qty, unit, unit_price, total_price, description)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`),
			id, it.StockItemID, strings.TrimSpace(it.ItemDate), it.ItemName, it.Qty, it.Unit, it.UnitPrice, lineTotal, it.Description,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal memperbarui item dokumen")
			return
		}
		if err := a.applyDocumentItemStockOut(tx, id, req.DocType, req.DocNumber, req.DocDate, req.Status, req.RecipientName, it, r); err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
	}

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyimpan pembaruan dokumen")
		return
	}

	writeJSON(w, http.StatusOK, "Dokumen berhasil diperbarui!", nil)
}

func (a *App) MarkDocumentPaid(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var req struct {
		RecordAccounting bool `json:"record_accounting"`
	}
	_ = decodeJSON(r, &req)

	var docType, docNumber, recipientName, status string
	var total float64
	var contactID, existingTxID sql.NullInt64

	err = a.DB.QueryRow(a.q(`
		SELECT doc_type, doc_number, recipient_name, status, total, contact_id, accounting_tx_id
		FROM documents WHERE id = ?`), id,
	).Scan(&docType, &docNumber, &recipientName, &status, &total, &contactID, &existingTxID)
	if err != nil {
		writeError(w, http.StatusNotFound, "Dokumen tidak ditemukan")
		return
	}

	tx, err := a.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memulai transaksi")
		return
	}
	defer tx.Rollback()

	var newTxID any
	if req.RecordAccounting && !existingTxID.Valid && total > 0 {
		var debitAccID, creditAccID int64
		_ = tx.QueryRow(`SELECT id FROM accounts WHERE code = '1102' LIMIT 1`).Scan(&debitAccID)
		if debitAccID == 0 {
			_ = tx.QueryRow(`SELECT id FROM accounts WHERE type = 'ASSET' LIMIT 1`).Scan(&debitAccID)
		}
		_ = tx.QueryRow(`SELECT id FROM accounts WHERE code = '4101' LIMIT 1`).Scan(&creditAccID)
		if creditAccID == 0 {
			_ = tx.QueryRow(`SELECT id FROM accounts WHERE type = 'REVENUE' LIMIT 1`).Scan(&creditAccID)
		}

		if debitAccID > 0 && creditAccID > 0 {
			var userID any
			if claims, ok := auth.UserFromContext(r.Context()); ok {
				userID = claims.UserID
			}
			txNumber := a.generateCode("accounting_transactions", "tx_number", "TRX")
			var cid any
			if contactID.Valid {
				cid = contactID.Int64
			}
			tid, err := a.Store.InsertAndGetID(tx, `
				INSERT INTO accounting_transactions (tx_number, tx_date, tx_type, debit_account_id, credit_account_id, contact_id, amount, description, reference, created_by)
				VALUES (?, ?, 'INCOME', ?, ?, ?, ?, ?, ?, ?)`,
				txNumber, time.Now().Format("2006-01-02"), debitAccID, creditAccID, cid, total,
				fmt.Sprintf("Pembayaran %s %s - %s", docType, docNumber, recipientName), docNumber, userID,
			)
			if err == nil {
				newTxID = tid
			}
		}
	}

	if newTxID != nil {
		_, err = tx.Exec(a.q(`UPDATE documents SET status = 'LUNAS', accounting_tx_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`), newTxID, id)
	} else {
		_, err = tx.Exec(a.q(`UPDATE documents SET status = 'LUNAS', updated_at = CURRENT_TIMESTAMP WHERE id = ?`), id)
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menandai lunas")
		return
	}

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyimpan status lunas")
		return
	}

	msg := fmt.Sprintf("%s %s ditandai LUNAS!", docType, docNumber)
	if newTxID != nil {
		msg += " Pemasukan otomatis dicatat ke Akuntansi."
	}
	writeJSON(w, http.StatusOK, msg, nil)
}

func (a *App) DeleteDocument(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	tx, err := a.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memulai transaksi hapus dokumen")
		return
	}
	defer tx.Rollback()

	if err := a.revertDocumentStock(tx, id); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengembalikan stok dokumen")
		return
	}

	res, err := tx.Exec(a.q(`DELETE FROM documents WHERE id = ?`), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus dokumen")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Dokumen tidak ditemukan")
		return
	}
	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyelesaikan penghapusan dokumen")
		return
	}
	writeJSON(w, http.StatusOK, "Dokumen berhasil dihapus", nil)
}

func (a *App) loadDocumentItems(docID int64) []models.DocumentItem {
	rows, err := a.DB.Query(a.q(`
		SELECT id, document_id, stock_item_id, COALESCE(item_date, ''), item_name, qty, unit, unit_price, total_price, description
		FROM document_items WHERE document_id = ? ORDER BY id ASC
	`), docID)
	if err != nil {
		return []models.DocumentItem{}
	}
	defer rows.Close()

	items := []models.DocumentItem{}
	for rows.Next() {
		var it models.DocumentItem
		var stockID sql.NullInt64
		if err := rows.Scan(&it.ID, &it.DocumentID, &stockID, &it.ItemDate, &it.ItemName, &it.Qty, &it.Unit, &it.UnitPrice, &it.TotalPrice, &it.Description); err == nil {
			if stockID.Valid {
				v := stockID.Int64
				it.StockItemID = &v
			}
			items = append(items, it)
		}
	}
	return items
}

func (a *App) applyDocumentItemStockOut(tx *sql.Tx, docID int64, docType, docNumber, docDate, status, recipient string, it models.DocumentItem, r *http.Request) error {
	if it.StockItemID == nil || *it.StockItemID <= 0 || it.Qty <= 0 {
		return nil
	}
	if strings.ToUpper(status) == "BATAL" {
		return nil
	}
	if docType != "INVOICE" && docType != "NOTA" {
		return nil
	}

	var curStock float64
	var itemName, unitName string
	if err := tx.QueryRow(a.q(`SELECT name, unit_name, current_stock FROM stock_items WHERE id = ?`), *it.StockItemID).Scan(&itemName, &unitName, &curStock); err != nil {
		return fmt.Errorf("barang stok tidak ditemukan")
	}
	if curStock < it.Qty {
		return fmt.Errorf("stok '%s' tidak mencukupi (tersedia %.2f %s, diminta %.2f)", itemName, curStock, unitName, it.Qty)
	}

	if _, err := tx.Exec(a.q(`UPDATE stock_items SET current_stock = current_stock - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`), it.Qty, *it.StockItemID); err != nil {
		return fmt.Errorf("gagal mengurangi stok '%s'", itemName)
	}

	var count int
	ym := time.Now().Format("200601")
	_ = tx.QueryRow(a.q(`SELECT COUNT(*) FROM stock_movements WHERE movement_number LIKE ?`), fmt.Sprintf("STK-%s-%%", ym)).Scan(&count)
	mvNum := fmt.Sprintf("STK-%s-%04d", ym, count+1)
	if randTok, err := auth.RandomState(); err == nil && len(randTok) >= 4 {
		mvNum = fmt.Sprintf("STK-%s-%04d-%s", ym, count+1, strings.ToUpper(randTok[:4]))
	}

	var userID any
	if claims, ok := auth.UserFromContext(r.Context()); ok {
		userID = claims.UserID
	}
	usedUnit := it.Unit
	if strings.TrimSpace(usedUnit) == "" {
		usedUnit = unitName
	}
	if docDate == "" {
		docDate = time.Now().Format("2006-01-02")
	}

	_, err := a.Store.InsertAndGetID(tx, `
		INSERT INTO stock_movements (
			movement_number, stock_item_id, movement_type, movement_date, quantity, unit_name,
			source_type, document_id, reference, notes, created_by
		) VALUES (?, ?, 'OUT', ?, ?, ?, 'INVOICE', ?, ?, ?, ?)`,
		mvNum, *it.StockItemID, docDate, it.Qty, usedUnit,
		docID, docNumber, fmt.Sprintf("Pengeluaran stok via %s %s (%s)", docType, docNumber, recipient), userID,
	)
	return err
}

func (a *App) revertDocumentStock(tx *sql.Tx, docID int64) error {
	rows, err := tx.Query(a.q(`SELECT stock_item_id, quantity FROM stock_movements WHERE document_id = ? AND movement_type = 'OUT'`), docID)
	if err != nil {
		return err
	}
	type rev struct {
		itemID int64
		qty    float64
	}
	var list []rev
	for rows.Next() {
		var itemID int64
		var qty float64
		if err := rows.Scan(&itemID, &qty); err == nil {
			list = append(list, rev{itemID: itemID, qty: qty})
		}
	}
	rows.Close()

	for _, r := range list {
		if _, err := tx.Exec(a.q(`UPDATE stock_items SET current_stock = current_stock + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`), r.qty, r.itemID); err != nil {
			return err
		}
	}
	_, err = tx.Exec(a.q(`DELETE FROM stock_movements WHERE document_id = ? AND movement_type = 'OUT'`), docID)
	return err
}

func computeDocumentTotals(d *models.Document) {
	if len(d.Items) > 0 {
		var sub float64
		for i := range d.Items {
			d.Items[i].TotalPrice = math.Round(d.Items[i].Qty * d.Items[i].UnitPrice)
			sub += d.Items[i].TotalPrice
		}
		d.Subtotal = sub
	}
	if d.DP1 < 0 {
		d.DP1 = 0
	}
	if d.DP2 < 0 {
		d.DP2 = 0
	}
	if d.Discount < 0 {
		d.Discount = 0
	}
	afterDiscount := d.Subtotal - d.Discount
	if afterDiscount < 0 {
		afterDiscount = 0
	}
	d.TaxAmount = math.Round(afterDiscount * (d.TaxPercent / 100.0))
	grand := afterDiscount + d.TaxAmount - d.DP1 - d.DP2
	if grand < 0 {
		grand = 0
	}
	d.Total = math.Round(grand)
}
