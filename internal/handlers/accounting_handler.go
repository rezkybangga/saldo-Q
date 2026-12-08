package handlers

import (
	"database/sql"
	"fmt"
	"net/http"
	"sort"
	"strings"
	"time"

	"saldo-q/internal/auth"
	"saldo-q/internal/models"
)

func (a *App) resolveDefaultAccounts(txType, taxCategory string) (int64, int64) {
	accMap := map[string]int64{}
	rows, err := a.DB.Query(`SELECT id, code FROM accounts`)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var id int64
			var code string
			if err := rows.Scan(&id, &code); err == nil {
				accMap[code] = id
			}
		}
	}
	bankID := accMap["1102"]
	if bankID == 0 {
		bankID = accMap["1101"]
	}
	switch txType {
	case "OPENING_BALANCE":
		eq := accMap["3101"]
		if eq == 0 {
			eq = bankID
		}
		return bankID, eq
	case "INCOME":
		rev := accMap["4101"]
		if rev == 0 {
			rev = bankID
		}
		return bankID, rev
	default: // EXPENSE
		expCode := "5101"
		switch strings.ToUpper(strings.TrimSpace(taxCategory)) {
		case "PPH21":
			expCode = "5103"
		case "OPERASIONAL_MATERIAL":
			expCode = "5102"
		}
		exp := accMap[expCode]
		if exp == 0 {
			exp = accMap["5101"]
		}
		if exp == 0 {
			exp = bankID
		}
		return exp, bankID
	}
}

func defaultTaxCategory(txType, description string) string {
	if txType == "OPENING_BALANCE" {
		return "NON_OBJEK"
	}
	if txType == "INCOME" {
		return "UMKM_FINAL"
	}
	k := strings.ToLower(description)
	for _, kw := range []string{"gaji", "grogol", "ongkos amp", "ongkos batching", "ongkos dbm", "ongkos jcon", "bon", "bonus", "mel2an", "p budi", "p muksin"} {
		if strings.Contains(k, kw) {
			return "PPH21"
		}
	}
	for _, kw := range []string{"pemasangan", "dinamo", "meknik"} {
		if strings.Contains(k, kw) {
			return "PPH23"
		}
	}
	for _, kw := range []string{"solar", "oli", "vanbelt", "conveyor", "konveyer", "screen", "bearing", "contactor", "contractor", "stempet", "kran", "stud", "mur", "uc-208", "wl 3/4", "pompa", "baut"} {
		if strings.Contains(k, kw) {
			return "OPERASIONAL_MATERIAL"
		}
	}
	return "OPERASIONAL"
}

func buildDateRangeFilter(col, month, startDate, endDate string) (string, []any, string, string) {
	startDate = strings.TrimSpace(startDate)
	endDate = strings.TrimSpace(endDate)
	month = strings.TrimSpace(month)

	if startDate != "" || endDate != "" {
		var conds []string
		var args []any
		if startDate != "" {
			conds = append(conds, col+" >= ?")
			args = append(args, startDate)
		}
		if endDate != "" {
			conds = append(conds, col+" <= ?")
			args = append(args, endDate)
		}
		label := startDate + " s/d " + endDate
		if startDate == "" {
			label = "s/d " + endDate
		} else if endDate == "" {
			label = "Mulai " + startDate
		} else if startDate == endDate {
			label = startDate
		}
		return " AND " + strings.Join(conds, " AND "), args, startDate, label
	}
	if month != "" {
		return " AND " + col + " LIKE ?", []any{month + "-%"}, month + "-01", month
	}
	return "", nil, "", "Semua Periode"
}

func (a *App) AccountingSummary(w http.ResponseWriter, r *http.Request) {
	month := strings.TrimSpace(r.URL.Query().Get("month"))
	startDate := strings.TrimSpace(r.URL.Query().Get("start_date"))
	endDate := strings.TrimSpace(r.URL.Query().Get("end_date"))
	var summary models.AccountingSummary

	condSQL, condArgs, carryBefore, _ := buildDateRangeFilter("tx_date", month, startDate, endDate)
	var priorBalance, periodOpening float64
	if carryBefore != "" {
		_ = a.DB.QueryRow(a.q(`
			SELECT COALESCE(SUM(
				CASE WHEN tx_type IN ('OPENING_BALANCE', 'INCOME') THEN amount
				     WHEN tx_type = 'EXPENSE' THEN -amount
				     ELSE 0 END
			), 0)
			FROM accounting_transactions
			WHERE tx_date < ? AND tx_type IN ('OPENING_BALANCE', 'INCOME', 'EXPENSE')`), carryBefore).Scan(&priorBalance)
	}
	_ = a.DB.QueryRow(a.q(`SELECT COALESCE(SUM(amount), 0) FROM accounting_transactions WHERE tx_type = 'OPENING_BALANCE'`+condSQL), condArgs...).Scan(&periodOpening)
	_ = a.DB.QueryRow(a.q(`SELECT COALESCE(SUM(amount), 0) FROM accounting_transactions WHERE tx_type = 'INCOME'`+condSQL), condArgs...).Scan(&summary.TotalIncome)
	_ = a.DB.QueryRow(a.q(`SELECT COALESCE(SUM(amount), 0) FROM accounting_transactions WHERE tx_type = 'EXPENSE'`+condSQL), condArgs...).Scan(&summary.TotalExpense)
	summary.OpeningBalance = priorBalance + periodOpening
	summary.NetProfit = summary.TotalIncome - summary.TotalExpense
	summary.CashBalance = summary.OpeningBalance + summary.TotalIncome - summary.TotalExpense

	_ = a.DB.QueryRow(`
		SELECT COALESCE(SUM(total), 0) FROM documents
		WHERE doc_type = 'INVOICE' AND status IN ('DRAFT', 'TERKIRIM')
	`).Scan(&summary.Receivables)

	_ = a.DB.QueryRow(`
		SELECT COALESCE(SUM(
			CASE WHEN ac.code = '2101' THEN t.amount ELSE 0 END -
			CASE WHEN ad.code = '2101' THEN t.amount ELSE 0 END
		), 0)
		FROM accounting_transactions t
		JOIN accounts ad ON ad.id = t.debit_account_id
		JOIN accounts ac ON ac.id = t.credit_account_id
	`).Scan(&summary.Payables)

	_ = a.DB.QueryRow(`SELECT COUNT(*) FROM contacts`).Scan(&summary.TotalContacts)
	_ = a.DB.QueryRow(`SELECT COUNT(*) FROM documents`).Scan(&summary.TotalDocs)
	_ = a.DB.QueryRow(`SELECT COUNT(*) FROM gallery_photos`).Scan(&summary.TotalPhotos)
	_ = a.DB.QueryRow(`SELECT COUNT(*) FROM letters`).Scan(&summary.TotalLetters)

	rows, err := a.DB.Query(`
		SELECT substr(tx_date, 1, 7) AS ym,
		       COALESCE(SUM(CASE WHEN tx_type = 'INCOME' THEN amount ELSE 0 END), 0) AS income,
		       COALESCE(SUM(CASE WHEN tx_type = 'EXPENSE' THEN amount ELSE 0 END), 0) AS expense
		FROM accounting_transactions
		WHERE tx_type IN ('INCOME', 'EXPENSE')
		GROUP BY ym
		ORDER BY ym DESC
		LIMIT 6
	`)
	if err == nil {
		defer rows.Close()
		var list []models.Monthly
		for rows.Next() {
			var m models.Monthly
			if err := rows.Scan(&m.Month, &m.Income, &m.Expense); err == nil {
				list = append(list, m)
			}
		}
		for i, j := 0, len(list)-1; i < j; i, j = i+1, j-1 {
			list[i], list[j] = list[j], list[i]
		}
		summary.MonthlySeries = list
	}
	if summary.MonthlySeries == nil {
		summary.MonthlySeries = []models.Monthly{}
	}

	writeJSON(w, http.StatusOK, "", summary)
}

func (a *App) ListAccounts(w http.ResponseWriter, r *http.Request) {
	month := strings.TrimSpace(r.URL.Query().Get("month"))
	startDate := strings.TrimSpace(r.URL.Query().Get("start_date"))
	endDate := strings.TrimSpace(r.URL.Query().Get("end_date"))

	condSQL, condArgs, _, _ := buildDateRangeFilter("tx_date", month, startDate, endDate)
	allArgs := append([]any{}, condArgs...)
	allArgs = append(allArgs, condArgs...)

	rows, err := a.DB.Query(a.q(`
		SELECT a.id, a.code, a.name, a.type, a.description, a.is_active, a.created_at,
		       COALESCE((SELECT SUM(amount) FROM accounting_transactions WHERE debit_account_id = a.id`+condSQL+`), 0) AS debit_total,
		       COALESCE((SELECT SUM(amount) FROM accounting_transactions WHERE credit_account_id = a.id`+condSQL+`), 0) AS credit_total
		FROM accounts a
		ORDER BY a.code ASC
	`), allArgs...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil daftar akun perkiraan")
		return
	}
	defer rows.Close()

	accounts := []models.Account{}
	for rows.Next() {
		var acc models.Account
		var activeInt int
		var debitTotal, creditTotal float64
		if err := rows.Scan(&acc.ID, &acc.Code, &acc.Name, &acc.Type, &acc.Description, &activeInt, &acc.CreatedAt, &debitTotal, &creditTotal); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca akun perkiraan")
			return
		}
		acc.IsActive = activeInt == 1
		if acc.Type == "ASSET" || acc.Type == "EXPENSE" {
			acc.Balance = debitTotal - creditTotal
		} else {
			acc.Balance = creditTotal - debitTotal
		}
		accounts = append(accounts, acc)
	}

	writeJSON(w, http.StatusOK, "", accounts)
}

func (a *App) CreateAccount(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Code        string `json:"code"`
		Name        string `json:"name"`
		Type        string `json:"type"`
		Description string `json:"description"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data akun tidak valid")
		return
	}
	req.Code = strings.TrimSpace(req.Code)
	req.Name = strings.TrimSpace(req.Name)
	req.Type = strings.ToUpper(strings.TrimSpace(req.Type))

	if req.Code == "" || req.Name == "" || req.Type == "" {
		writeError(w, http.StatusBadRequest, "Kode, nama, dan tipe akun wajib diisi")
		return
	}

	id, err := a.Store.InsertAndGetID(
		a.DB,
		`INSERT INTO accounts (code, name, type, description) VALUES (?, ?, ?, ?)`,
		req.Code, req.Name, req.Type, strings.TrimSpace(req.Description),
	)
	if err != nil {
		writeError(w, http.StatusConflict, "Kode akun sudah digunakan atau tipe akun tidak valid")
		return
	}

	writeJSON(w, http.StatusCreated, "Akun perkiraan '"+req.Name+"' berhasil ditambahkan!", map[string]any{"id": id})
}

func (a *App) DeleteAccount(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var txCount int
	_ = a.DB.QueryRow(a.q(`SELECT COUNT(*) FROM accounting_transactions WHERE debit_account_id = ? OR credit_account_id = ?`), id, id).Scan(&txCount)
	if txCount > 0 {
		writeError(w, http.StatusBadRequest, "Akun sudah memiliki transaksi akuntansi dan tidak dapat dihapus")
		return
	}

	res, err := a.DB.Exec(a.q(`DELETE FROM accounts WHERE id = ?`), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus akun")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Akun tidak ditemukan")
		return
	}
	writeJSON(w, http.StatusOK, "Akun perkiraan berhasil dihapus", nil)
}

func (a *App) ListTransactions(w http.ResponseWriter, r *http.Request) {
	txType := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("tx_type")))
	taxCategory := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("tax_category")))
	month := strings.TrimSpace(r.URL.Query().Get("month"))
	startDate := strings.TrimSpace(r.URL.Query().Get("start_date"))
	endDate := strings.TrimSpace(r.URL.Query().Get("end_date"))
	q := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("q")))

	var running float64
	query := `
		SELECT t.id, t.tx_number, t.tx_date, t.tx_type,
		       t.debit_account_id, ad.name, ad.code,
		       t.credit_account_id, ac.name, ac.code,
		       t.contact_id, COALESCE(c.name, ''), t.amount, t.description,
		       COALESCE(t.qty_text, ''), COALESCE(t.unit_price_text, ''), COALESCE(t.tax_category, ''),
		       t.reference, COALESCE(t.receipt_image, ''), t.created_at
		FROM accounting_transactions t
		JOIN accounts ad ON ad.id = t.debit_account_id
		JOIN accounts ac ON ac.id = t.credit_account_id
		LEFT JOIN contacts c ON c.id = t.contact_id
		WHERE t.tx_type IN ('OPENING_BALANCE', 'INCOME', 'EXPENSE')
	`
	condSQL, condArgs, carryBefore, _ := buildDateRangeFilter("t.tx_date", month, startDate, endDate)
	if carryBefore != "" {
		_ = a.DB.QueryRow(a.q(`
			SELECT COALESCE(SUM(
				CASE WHEN tx_type IN ('OPENING_BALANCE', 'INCOME') THEN amount
				     WHEN tx_type = 'EXPENSE' THEN -amount
				     ELSE 0 END
			), 0)
			FROM accounting_transactions WHERE tx_date < ? AND tx_type IN ('OPENING_BALANCE', 'INCOME', 'EXPENSE')`),
			carryBefore).Scan(&running)
	}
	query += condSQL + ` ORDER BY t.tx_date ASC, t.id ASC`

	rows, err := a.DB.Query(a.q(query), condArgs...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil transaksi akuntansi")
		return
	}
	defer rows.Close()

	list := []models.AccountingTransaction{}
	rowNo := 0
	for rows.Next() {
		var t models.AccountingTransaction
		var contactID sql.NullInt64
		if err := rows.Scan(
			&t.ID, &t.TxNumber, &t.TxDate, &t.TxType,
			&t.DebitAccountID, &t.DebitAccountName, &t.DebitAccountCode,
			&t.CreditAccountID, &t.CreditAccountName, &t.CreditAccountCode,
			&contactID, &t.ContactName, &t.Amount, &t.Description,
			&t.QtyText, &t.UnitPriceText, &t.TaxCategory,
			&t.Reference, &t.ReceiptImage, &t.CreatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca data transaksi")
			return
		}
		if contactID.Valid {
			v := contactID.Int64
			t.ContactID = &v
		}
		rowNo++
		t.RowNo = rowNo

		switch t.TxType {
		case "OPENING_BALANCE", "INCOME":
			running += t.Amount
		case "EXPENSE":
			running -= t.Amount
		}
		t.RunningBalance = running

		if txType != "" && t.TxType != txType {
			continue
		}
		if taxCategory != "" && strings.ToUpper(t.TaxCategory) != taxCategory {
			continue
		}
		if q != "" {
			haystack := strings.ToLower(t.TxNumber + " " + t.Description + " " + t.Reference + " " + t.ContactName + " " + t.QtyText + " " + t.UnitPriceText)
			if !strings.Contains(haystack, q) {
				continue
			}
		}
		list = append(list, t)
	}

	writeJSON(w, http.StatusOK, "", list)
}

func (a *App) CreateTransaction(w http.ResponseWriter, r *http.Request) {
	var req struct {
		TxDate          string  `json:"tx_date"`
		TxType          string  `json:"tx_type"`
		DebitAccountID  int64   `json:"debit_account_id"`
		CreditAccountID int64   `json:"credit_account_id"`
		ContactID       *int64  `json:"contact_id"`
		Amount          float64 `json:"amount"`
		Description     string  `json:"description"`
		QtyText         string  `json:"qty_text"`
		UnitPriceText   string  `json:"unit_price_text"`
		TaxCategory     string  `json:"tax_category"`
		Reference       string  `json:"reference"`
		ReceiptImage    string  `json:"receipt_image"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data transaksi tidak valid")
		return
	}

	req.TxType = strings.ToUpper(strings.TrimSpace(req.TxType))
	req.Description = strings.TrimSpace(req.Description)
	if req.TxType != "OPENING_BALANCE" && req.TxType != "INCOME" && req.TxType != "EXPENSE" {
		writeError(w, http.StatusBadRequest, "Tipe transaksi harus SALDO AWAL (OPENING_BALANCE), PEMASUKAN (INCOME), atau PENGELUARAN (EXPENSE)")
		return
	}
	if req.TxDate == "" {
		req.TxDate = time.Now().Format("2006-01-02")
	}
	if req.Amount <= 0 {
		writeError(w, http.StatusBadRequest, "Nominal transaksi harus lebih dari 0")
		return
	}
	if req.Description == "" {
		writeError(w, http.StatusBadRequest, "Keterangan transaksi wajib diisi")
		return
	}
	if strings.TrimSpace(req.TaxCategory) == "" {
		req.TaxCategory = defaultTaxCategory(req.TxType, req.Description)
	}
	if req.DebitAccountID <= 0 || req.CreditAccountID <= 0 {
		defD, defC := a.resolveDefaultAccounts(req.TxType, req.TaxCategory)
		if req.DebitAccountID <= 0 {
			req.DebitAccountID = defD
		}
		if req.CreditAccountID <= 0 {
			req.CreditAccountID = defC
		}
	}
	if req.DebitAccountID == req.CreditAccountID {
		writeError(w, http.StatusBadRequest, "Akun debit dan kredit tidak boleh sama")
		return
	}

	var userID any
	if claims, ok := auth.UserFromContext(r.Context()); ok {
		userID = claims.UserID
	}

	txNumber := a.generateCode("accounting_transactions", "tx_number", "TRX")
	if randTok, err := auth.RandomState(); err == nil && len(randTok) >= 4 {
		txNumber = txNumber + "-" + strings.ToUpper(randTok[:4])
	}
	id, err := a.Store.InsertAndGetID(
		a.DB,
		`INSERT INTO accounting_transactions (
			tx_number, tx_date, tx_type, debit_account_id, credit_account_id, contact_id,
			amount, description, qty_text, unit_price_text, tax_category, reference, receipt_image, created_by
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		txNumber, req.TxDate, req.TxType, req.DebitAccountID, req.CreditAccountID, req.ContactID,
		req.Amount, req.Description, strings.TrimSpace(req.QtyText), strings.TrimSpace(req.UnitPriceText),
		strings.TrimSpace(req.TaxCategory), strings.TrimSpace(req.Reference), strings.TrimSpace(req.ReceiptImage), userID,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Gagal menyimpan transaksi akuntansi: periksa akun/relasi yang dipilih")
		return
	}

	writeJSON(w, http.StatusCreated, "Transaksi "+txNumber+" berhasil dicatat!", map[string]any{
		"id":        id,
		"tx_number": txNumber,
	})
}

func (a *App) UpdateTransaction(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var req struct {
		TxDate          string  `json:"tx_date"`
		TxType          string  `json:"tx_type"`
		DebitAccountID  int64   `json:"debit_account_id"`
		CreditAccountID int64   `json:"credit_account_id"`
		ContactID       *int64  `json:"contact_id"`
		Amount          float64 `json:"amount"`
		Description     string  `json:"description"`
		QtyText         string  `json:"qty_text"`
		UnitPriceText   string  `json:"unit_price_text"`
		TaxCategory     string  `json:"tax_category"`
		Reference       string  `json:"reference"`
		ReceiptImage    *string `json:"receipt_image"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data edit transaksi tidak valid")
		return
	}

	req.TxType = strings.ToUpper(strings.TrimSpace(req.TxType))
	req.Description = strings.TrimSpace(req.Description)
	if req.TxType != "OPENING_BALANCE" && req.TxType != "INCOME" && req.TxType != "EXPENSE" {
		writeError(w, http.StatusBadRequest, "Tipe transaksi harus OPENING_BALANCE, INCOME, atau EXPENSE")
		return
	}
	if strings.TrimSpace(req.TxDate) == "" || req.Amount <= 0 || req.Description == "" {
		writeError(w, http.StatusBadRequest, "Tanggal, keterangan, dan nominal (> 0) wajib diisi")
		return
	}
	if strings.TrimSpace(req.TaxCategory) == "" {
		req.TaxCategory = defaultTaxCategory(req.TxType, req.Description)
	}
	if req.DebitAccountID <= 0 || req.CreditAccountID <= 0 {
		defD, defC := a.resolveDefaultAccounts(req.TxType, req.TaxCategory)
		if req.DebitAccountID <= 0 {
			req.DebitAccountID = defD
		}
		if req.CreditAccountID <= 0 {
			req.CreditAccountID = defC
		}
	}

	var existingReceipt string
	if err := a.DB.QueryRow(a.q(`SELECT COALESCE(receipt_image, '') FROM accounting_transactions WHERE id = ?`), id).Scan(&existingReceipt); err != nil {
		writeError(w, http.StatusNotFound, "Transaksi tidak ditemukan")
		return
	}
	receiptVal := existingReceipt
	if req.ReceiptImage != nil {
		receiptVal = strings.TrimSpace(*req.ReceiptImage)
	}

	_, err = a.DB.Exec(a.q(`
		UPDATE accounting_transactions
		SET tx_date = ?, tx_type = ?, debit_account_id = ?, credit_account_id = ?, contact_id = ?,
		    amount = ?, description = ?, qty_text = ?, unit_price_text = ?, tax_category = ?,
		    reference = ?, receipt_image = ?
		WHERE id = ?`),
		strings.TrimSpace(req.TxDate), req.TxType, req.DebitAccountID, req.CreditAccountID, req.ContactID,
		req.Amount, req.Description, strings.TrimSpace(req.QtyText), strings.TrimSpace(req.UnitPriceText),
		strings.TrimSpace(req.TaxCategory), strings.TrimSpace(req.Reference), receiptVal, id,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Gagal memperbarui transaksi akuntansi")
		return
	}
	writeJSON(w, http.StatusOK, "Transaksi berhasil diperbarui!", nil)
}

func (a *App) ImportTransactions(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Rows []struct {
			TxDate        string  `json:"tx_date"`
			TxType        string  `json:"tx_type"`
			Description   string  `json:"description"`
			QtyText       string  `json:"qty_text"`
			UnitPriceText string  `json:"unit_price_text"`
			Amount        float64 `json:"amount"`
			TaxCategory   string  `json:"tax_category"`
			Reference     string  `json:"reference"`
		} `json:"rows"`
	}
	if err := decodeJSON(r, &req); err != nil || len(req.Rows) == 0 {
		writeError(w, http.StatusBadRequest, "Data impor kosong atau format tidak valid")
		return
	}

	var userID any
	if claims, ok := auth.UserFromContext(r.Context()); ok {
		userID = claims.UserID
	}

	tx, err := a.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memulai transaksi impor")
		return
	}
	defer tx.Rollback()

	inserted := 0
	baseTs := time.Now().Unix()
	for idx, row := range req.Rows {
		tType := strings.ToUpper(strings.TrimSpace(row.TxType))
		desc := strings.TrimSpace(row.Description)
		if desc == "" || row.Amount <= 0 {
			continue
		}
		if tType != "OPENING_BALANCE" && tType != "INCOME" && tType != "EXPENSE" {
			tType = "EXPENSE"
		}
		tDate := strings.TrimSpace(row.TxDate)
		if tDate == "" {
			tDate = time.Now().Format("2006-01-02")
		}
		taxCat := strings.TrimSpace(row.TaxCategory)
		if taxCat == "" {
			taxCat = defaultTaxCategory(tType, desc)
		}
		defD, defC := a.resolveDefaultAccounts(tType, taxCat)
		txNum := fmt.Sprintf("IMP-%d-%04d", baseTs, idx+1)
		if _, err := tx.Exec(a.q(`
			INSERT INTO accounting_transactions (
				tx_number, tx_date, tx_type, debit_account_id, credit_account_id,
				amount, description, qty_text, unit_price_text, tax_category, reference, created_by
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
			txNum, tDate, tType, defD, defC, row.Amount, desc,
			strings.TrimSpace(row.QtyText), strings.TrimSpace(row.UnitPriceText), taxCat,
			strings.TrimSpace(row.Reference), userID,
		); err == nil {
			inserted++
		}
	}

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyelesaikan impor transaksi")
		return
	}
	writeJSON(w, http.StatusCreated, fmt.Sprintf("%d baris transaksi berhasil diimpor!", inserted), map[string]any{"inserted": inserted})
}

func (a *App) GetMonthlyTaxReport(w http.ResponseWriter, r *http.Request) {
	month := strings.TrimSpace(r.URL.Query().Get("month"))
	startDate := strings.TrimSpace(r.URL.Query().Get("start_date"))
	endDate := strings.TrimSpace(r.URL.Query().Get("end_date"))
	allMode := strings.TrimSpace(r.URL.Query().Get("all"))
	if month == "" && startDate == "" && endDate == "" && allMode == "" {
		month = "2026-08"
	}

	condSQL, condArgs, carryBefore, periodLabel := buildDateRangeFilter("tx_date", month, startDate, endDate)

	var carryForward float64
	if carryBefore != "" {
		_ = a.DB.QueryRow(a.q(`
			SELECT COALESCE(SUM(
				CASE WHEN tx_type IN ('OPENING_BALANCE', 'INCOME') THEN amount
				     WHEN tx_type = 'EXPENSE' THEN -amount
				     ELSE 0 END
			), 0)
			FROM accounting_transactions WHERE tx_date < ? AND tx_type IN ('OPENING_BALANCE', 'INCOME', 'EXPENSE')`),
			carryBefore).Scan(&carryForward)
	}

	rows, err := a.DB.Query(a.q(`
		SELECT tx_date, tx_type, amount, description, COALESCE(qty_text, ''), COALESCE(unit_price_text, ''), COALESCE(tax_category, '')
		FROM accounting_transactions
		WHERE tx_type IN ('OPENING_BALANCE', 'INCOME', 'EXPENSE')`+condSQL+`
		ORDER BY tx_date ASC, id ASC
	`), condArgs...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyusun laporan pajak bulanan")
		return
	}
	defer rows.Close()

	type taxCatAgg struct {
		Category string  `json:"category"`
		Label    string  `json:"label"`
		Count    int     `json:"count"`
		Total    float64 `json:"total"`
	}
	type incomeAgg struct {
		Source string  `json:"source"`
		Count  int     `json:"count"`
		Total  float64 `json:"total"`
	}
	type dailyAgg struct {
		Date    string  `json:"date"`
		Income  float64 `json:"income"`
		Expense float64 `json:"expense"`
		Closing float64 `json:"closing"`
	}

	var monthOpening, totalIncome, totalExpense float64
	var txCount, incCount, expCount int
	var pph21Base, pph23Base, materialExpense, generalExpense float64
	catTotals := map[string]*taxCatAgg{}
	incSources := map[string]*incomeAgg{}
	dailyMap := map[string]*dailyAgg{}
	dailyOrder := []string{}

	catLabels := map[string]string{
		"PPH21":                "PPh 21 — Gaji, Upah & Ongkos Angkut",
		"PPH23":                "PPh 23 — Jasa Perbaikan & Pemasangan",
		"OPERASIONAL_MATERIAL": "Biaya BBM Solar, Oli & Sparepart/Material",
		"OPERASIONAL":          "Biaya Operasional Kantor, Listrik & Umum",
	}

	running := carryForward
	for rows.Next() {
		var tDate, tType, desc, qtyT, unitT, taxCat string
		var amt float64
		if err := rows.Scan(&tDate, &tType, &amt, &desc, &qtyT, &unitT, &taxCat); err != nil {
			continue
		}
		txCount++
		if taxCat == "" {
			taxCat = defaultTaxCategory(tType, desc)
		}
		dEntry, ok := dailyMap[tDate]
		if !ok {
			dEntry = &dailyAgg{Date: tDate}
			dailyMap[tDate] = dEntry
			dailyOrder = append(dailyOrder, tDate)
		}

		switch tType {
		case "OPENING_BALANCE":
			monthOpening += amt
			running += amt
		case "INCOME":
			totalIncome += amt
			incCount++
			running += amt
			dEntry.Income += amt
			srcKey := strings.TrimSpace(desc)
			if _, ok := incSources[srcKey]; !ok {
				incSources[srcKey] = &incomeAgg{Source: srcKey}
			}
			incSources[srcKey].Count++
			incSources[srcKey].Total += amt
		case "EXPENSE":
			totalExpense += amt
			expCount++
			running -= amt
			dEntry.Expense += amt

			switch taxCat {
			case "PPH21":
				pph21Base += amt
			case "PPH23":
				pph23Base += amt
			case "OPERASIONAL_MATERIAL":
				materialExpense += amt
			default:
				taxCat = "OPERASIONAL"
				generalExpense += amt
			}

			if _, ok := catTotals[taxCat]; !ok {
				lbl := catLabels[taxCat]
				if lbl == "" {
					lbl = taxCat
				}
				catTotals[taxCat] = &taxCatAgg{Category: taxCat, Label: lbl}
			}
			catTotals[taxCat].Count++
			catTotals[taxCat].Total += amt
		}
		dEntry.Closing = running
	}

	expenseBreakdown := []taxCatAgg{}
	for _, v := range catTotals {
		expenseBreakdown = append(expenseBreakdown, *v)
	}
	sort.Slice(expenseBreakdown, func(i, j int) bool {
		return expenseBreakdown[i].Total > expenseBreakdown[j].Total
	})

	incomeBreakdown := []incomeAgg{}
	for _, v := range incSources {
		incomeBreakdown = append(incomeBreakdown, *v)
	}
	sort.Slice(incomeBreakdown, func(i, j int) bool {
		return incomeBreakdown[i].Total > incomeBreakdown[j].Total
	})

	dailyRekap := []dailyAgg{}
	for _, d := range dailyOrder {
		dailyRekap = append(dailyRekap, *dailyMap[d])
	}

	openingTotal := carryForward + monthOpening
	netProfit := totalIncome - totalExpense
	closingBalance := openingTotal + netProfit

	writeJSON(w, http.StatusOK, "", map[string]any{
		"month":              periodLabel,
		"start_date":         startDate,
		"end_date":           endDate,
		"tx_count":           txCount,
		"income_count":       incCount,
		"expense_count":      expCount,
		"opening_balance":    openingTotal,
		"total_income":       totalIncome,
		"total_expense":      totalExpense,
		"net_profit":         netProfit,
		"closing_balance":    closingBalance,
		"pph_final_05":       totalIncome * 0.005,
		"dpp_ppn":            totalIncome,
		"ppn_11":             totalIncome * 0.11,
		"pph21_base":         pph21Base,
		"pph23_base":         pph23Base,
		"material_expense":   materialExpense,
		"general_expense":    generalExpense,
		"expense_breakdown":  expenseBreakdown,
		"income_breakdown":   incomeBreakdown,
		"daily_rekap":        dailyRekap,
	})
}

func (a *App) DeleteTransaction(w http.ResponseWriter, r *http.Request) {
	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	res, err := a.DB.Exec(a.q(`DELETE FROM accounting_transactions WHERE id = ?`), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus transaksi")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Transaksi tidak ditemukan")
		return
	}

	writeJSON(w, http.StatusOK, "Transaksi akuntansi berhasil dihapus", nil)
}
