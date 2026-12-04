package handlers

import (
	"database/sql"
	"fmt"
	"net/http"
	"strings"
	"time"

	"saldo-q/internal/auth"
	"saldo-q/internal/models"
)

func (a *App) ListDocuments(w http.ResponseWriter, r *http.Request) {
	docType := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("doc_type")))
	status := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("status")))
	q := strings.TrimSpace(r.URL.Query().Get("q"))

	query := `
		SELECT id, doc_type, doc_number, doc_date, due_date, contact_id,
		       recipient_name, recipient_address, recipient_phone, status,
		       subtotal, discount, tax_percent, tax_amount, total,
		       payment_method, purpose, notes, signed_by, signed_title, accounting_tx_id,
		       created_at, updated_at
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
		if err := rows.Scan(
			&d.ID, &d.DocType, &d.DocNumber, &d.DocDate, &d.DueDate, &cid,
			&d.RecipientName, &d.RecipientAddress, &d.RecipientPhone, &d.Status,
			&d.Subtotal, &d.Discount, &d.TaxPercent, &d.TaxAmount, &d.Total,
			&d.PaymentMethod, &d.Purpose, &d.Notes, &d.SignedBy, &d.SignedTitle, &txid,
			&d.CreatedAt, &d.UpdatedAt,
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
	err = a.DB.QueryRow(a.q(`
		SELECT id, doc_type, doc_number, doc_date, due_date, contact_id,
		       recipient_name, recipient_address, recipient_phone, status,
		       subtotal, discount, tax_percent, tax_amount, total,
		       payment_method, purpose, notes, signed_by, signed_title, accounting_tx_id,
		       created_at, updated_at
		FROM documents WHERE id = ?
	`), id).Scan(
		&d.ID, &d.DocType, &d.DocNumber, &d.DocDate, &d.DueDate, &cid,
		&d.RecipientName, &d.RecipientAddress, &d.RecipientPhone, &d.Status,
		&d.Subtotal, &d.Discount, &d.TaxPercent, &d.TaxAmount, &d.Total,
		&d.PaymentMethod, &d.Purpose, &d.Notes, &d.SignedBy, &d.SignedTitle, &txid,
		&d.CreatedAt, &d.UpdatedAt,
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

	docID, err := a.Store.InsertAndGetID(tx, `
		INSERT INTO documents (
			doc_type, doc_number, doc_date, due_date, contact_id,
			recipient_name, recipient_address, recipient_phone, status,
			subtotal, discount, tax_percent, tax_amount, total,
			payment_method, purpose, notes, signed_by, signed_title
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		req.DocType, req.DocNumber, req.DocDate, req.DueDate, req.ContactID,
		req.RecipientName, req.RecipientAddress, req.RecipientPhone, req.Status,
		req.Subtotal, req.Discount, req.TaxPercent, req.TaxAmount, req.Total,
		req.PaymentMethod, req.Purpose, req.Notes, req.SignedBy, req.SignedTitle,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Gagal menyimpan dokumen (nomor mungkin duplikat)")
		return
	}

	if err := a.saveDocumentItemsAndStock(tx, docID, req); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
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

	var existingDocNum, existingDocType string
	if err := tx.QueryRow(a.q(`SELECT doc_number, doc_type FROM documents WHERE id = ?`), id).Scan(&existingDocNum, &existingDocType); err != nil {
		writeError(w, http.StatusNotFound, "Dokumen tidak ditemukan")
		return
	}
	if req.DocNumber == "" {
		req.DocNumber = existingDocNum
	}
	if req.DocType == "" {
		req.DocType = existingDocType
	}

	_, err = tx.Exec(a.q(`
		UPDATE documents SET
			doc_date = ?, due_date = ?, contact_id = ?,
			recipient_name = ?, recipient_address = ?, recipient_phone = ?, status = ?,
			subtotal = ?, discount = ?, tax_percent = ?, tax_amount = ?, total = ?,
			payment_method = ?, purpose = ?, notes = ?, signed_by = ?, signed_title = ?,
			updated_at = CURRENT_TIMESTAMP
		WHERE id = ?`),
		req.DocDate, req.DueDate, req.ContactID,
		req.RecipientName, req.RecipientAddress, req.RecipientPhone, req.Status,
		req.Subtotal, req.Discount, req.TaxPercent, req.TaxAmount, req.Total,
		req.PaymentMethod, req.Purpose, req.Notes, req.SignedBy, req.SignedTitle, id,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Gagal memperbarui dokumen")
		return
	}

	a.restoreDocumentStock(tx, id)
	_, _ = tx.Exec(a.q(`DELETE FROM document_items WHERE document_id = ?`), id)

	if err := a.saveDocumentItemsAndStock(tx, id, req); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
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
			txNumber := a.generateCodeOn(tx, "accounting_transactions", "tx_number", "TRX")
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
		writeError(w, http.StatusInternalServerError, "Gagal memulai transaksi hapus")
		return
	}
	defer tx.Rollback()

	a.restoreDocumentStock(tx, id)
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

func (a *App) saveDocumentItemsAndStock(tx *sql.Tx, docID int64, req models.Document) error {
	deductStock := (req.DocType == "INVOICE" || req.DocType == "NOTA") && strings.ToUpper(req.Status) != "BATAL"
	for idx, it := range req.Items {
		if strings.TrimSpace(it.ItemName) == "" {
			continue
		}
		lineTotal := it.Qty * it.UnitPrice
		if it.Unit == "" {
			it.Unit = "pcs"
		}
		_, err := tx.Exec(a.q(`
			INSERT INTO document_items (document_id, stock_item_id, item_name, qty, unit, unit_price, total_price, description)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)`),
			docID, it.StockItemID, it.ItemName, it.Qty, it.Unit, it.UnitPrice, lineTotal, it.Description,
		)
		if err != nil {
			return fmt.Errorf("gagal menyimpan item dokumen")
		}

		if deductStock && it.StockItemID != nil && *it.StockItemID > 0 && it.Qty > 0 {
			movNum := fmt.Sprintf("STK-OUT-%d-%d-%d", docID, idx+1, time.Now().UnixNano()%10000)
			_, err := tx.Exec(a.q(`
				INSERT INTO stock_movements (
					movement_number, stock_item_id, movement_type, movement_date, quantity, unit_name,
					source_type, net_weight, document_id, reference, notes
				) VALUES (?, ?, 'OUT', ?, ?, ?, ?, ?, ?, ?, ?)`),
				movNum, *it.StockItemID, req.DocDate, it.Qty, it.Unit,
				req.DocType, it.Qty, docID, req.DocNumber,
				fmt.Sprintf("Keluar via %s %s - %s", req.DocType, req.DocNumber, req.RecipientName),
			)
			if err != nil {
				return fmt.Errorf("gagal mencatat pengeluaran stok dari %s", req.DocType)
			}
			_, _ = tx.Exec(
				a.q(`UPDATE stock_items SET current_stock = current_stock - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`),
				it.Qty, *it.StockItemID,
			)
		}
	}
	return nil
}

func (a *App) restoreDocumentStock(tx *sql.Tx, docID int64) {
	rows, err := tx.Query(a.q(`SELECT stock_item_id, quantity FROM stock_movements WHERE document_id = ? AND movement_type = 'OUT'`), docID)
	if err != nil {
		return
	}
	type restoreItem struct {
		stockID int64
		qty     float64
	}
	var items []restoreItem
	for rows.Next() {
		var r restoreItem
		if err := rows.Scan(&r.stockID, &r.qty); err == nil {
			items = append(items, r)
		}
	}
	rows.Close()

	for _, it := range items {
		_, _ = tx.Exec(a.q(`UPDATE stock_items SET current_stock = current_stock + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`), it.qty, it.stockID)
	}
	_, _ = tx.Exec(a.q(`DELETE FROM stock_movements WHERE document_id = ?`), docID)
}

func (a *App) loadDocumentItems(docID int64) []models.DocumentItem {
	rows, err := a.DB.Query(a.q(`
		SELECT id, document_id, stock_item_id, item_name, qty, unit, unit_price, total_price, description
		FROM document_items WHERE document_id = ? ORDER BY id ASC
	`), docID)
	if err != nil {
		return []models.DocumentItem{}
	}
	defer rows.Close()

	items := []models.DocumentItem{}
	for rows.Next() {
		var it models.DocumentItem
		var sid sql.NullInt64
		if err := rows.Scan(&it.ID, &it.DocumentID, &sid, &it.ItemName, &it.Qty, &it.Unit, &it.UnitPrice, &it.TotalPrice, &it.Description); err == nil {
			if sid.Valid {
				v := sid.Int64
				it.StockItemID = &v
			}
			items = append(items, it)
		}
	}
	return items
}

func computeDocumentTotals(d *models.Document) {
	if len(d.Items) > 0 {
		var sub float64
		for i := range d.Items {
			d.Items[i].TotalPrice = d.Items[i].Qty * d.Items[i].UnitPrice
			sub += d.Items[i].TotalPrice
		}
		d.Subtotal = sub
	}
	afterDiscount := d.Subtotal - d.Discount
	if afterDiscount < 0 {
		afterDiscount = 0
	}
	d.TaxAmount = afterDiscount * (d.TaxPercent / 100.0)
	d.Total = afterDiscount + d.TaxAmount
}
