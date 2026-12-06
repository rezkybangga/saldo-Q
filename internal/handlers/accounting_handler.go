package handlers

import (
	"database/sql"
	"net/http"
	"strings"
	"time"

	"saldo-q/internal/auth"
	"saldo-q/internal/models"
)

func (a *App) AccountingSummary(w http.ResponseWriter, r *http.Request) {
	var summary models.AccountingSummary

	_ = a.DB.QueryRow(`SELECT COALESCE(SUM(amount), 0) FROM accounting_transactions WHERE tx_type = 'INCOME'`).Scan(&summary.TotalIncome)
	_ = a.DB.QueryRow(`SELECT COALESCE(SUM(amount), 0) FROM accounting_transactions WHERE tx_type = 'EXPENSE'`).Scan(&summary.TotalExpense)
	summary.NetProfit = summary.TotalIncome - summary.TotalExpense

	_ = a.DB.QueryRow(`
		SELECT COALESCE(SUM(
			CASE WHEN ad.code IN ('1101', '1102') THEN t.amount ELSE 0 END -
			CASE WHEN ac.code IN ('1101', '1102') THEN t.amount ELSE 0 END
		), 0)
		FROM accounting_transactions t
		JOIN accounts ad ON ad.id = t.debit_account_id
		JOIN accounts ac ON ac.id = t.credit_account_id
	`).Scan(&summary.CashBalance)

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
	rows, err := a.DB.Query(`
		SELECT a.id, a.code, a.name, a.type, a.description, a.is_active, a.created_at,
		       COALESCE((SELECT SUM(amount) FROM accounting_transactions WHERE debit_account_id = a.id), 0) AS debit_total,
		       COALESCE((SELECT SUM(amount) FROM accounting_transactions WHERE credit_account_id = a.id), 0) AS credit_total
		FROM accounts a
		ORDER BY a.code ASC
	`)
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
	txType := strings.TrimSpace(r.URL.Query().Get("tx_type"))
	q := strings.TrimSpace(r.URL.Query().Get("q"))

	query := `
		SELECT t.id, t.tx_number, t.tx_date, t.tx_type,
		       t.debit_account_id, ad.name, ad.code,
		       t.credit_account_id, ac.name, ac.code,
		       t.contact_id, COALESCE(c.name, ''), t.amount, t.description, t.reference, COALESCE(t.receipt_image, ''), t.created_at
		FROM accounting_transactions t
		JOIN accounts ad ON ad.id = t.debit_account_id
		JOIN accounts ac ON ac.id = t.credit_account_id
		LEFT JOIN contacts c ON c.id = t.contact_id
		WHERE 1=1
	`
	args := []any{}
	if txType != "" {
		query += ` AND t.tx_type = ?`
		args = append(args, txType)
	}
	if q != "" {
		query += ` AND (t.tx_number LIKE ? OR t.description LIKE ? OR t.reference LIKE ? OR c.name LIKE ?)`
		like := "%" + q + "%"
		args = append(args, like, like, like, like)
	}
	query += ` ORDER BY t.tx_date DESC, t.id DESC`

	rows, err := a.DB.Query(a.q(query), args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil transaksi akuntansi")
		return
	}
	defer rows.Close()

	list := []models.AccountingTransaction{}
	for rows.Next() {
		var t models.AccountingTransaction
		var contactID sql.NullInt64
		if err := rows.Scan(
			&t.ID, &t.TxNumber, &t.TxDate, &t.TxType,
			&t.DebitAccountID, &t.DebitAccountName, &t.DebitAccountCode,
			&t.CreditAccountID, &t.CreditAccountName, &t.CreditAccountCode,
			&contactID, &t.ContactName, &t.Amount, &t.Description, &t.Reference, &t.ReceiptImage, &t.CreatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca data transaksi")
			return
		}
		if contactID.Valid {
			v := contactID.Int64
			t.ContactID = &v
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
		Reference       string  `json:"reference"`
		ReceiptImage    string  `json:"receipt_image"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data transaksi tidak valid")
		return
	}

	req.TxType = strings.ToUpper(strings.TrimSpace(req.TxType))
	req.Description = strings.TrimSpace(req.Description)
	if req.TxDate == "" {
		req.TxDate = time.Now().Format("2006-01-02")
	}
	if req.DebitAccountID <= 0 || req.CreditAccountID <= 0 {
		writeError(w, http.StatusBadRequest, "Akun debit dan akun kredit wajib dipilih")
		return
	}
	if req.DebitAccountID == req.CreditAccountID {
		writeError(w, http.StatusBadRequest, "Akun debit dan kredit tidak boleh sama")
		return
	}
	if req.Amount <= 0 {
		writeError(w, http.StatusBadRequest, "Nominal transaksi harus lebih dari 0")
		return
	}
	if req.Description == "" {
		writeError(w, http.StatusBadRequest, "Keterangan transaksi wajib diisi")
		return
	}

	var userID any
	if claims, ok := auth.UserFromContext(r.Context()); ok {
		userID = claims.UserID
	}

	txNumber := a.generateCode("accounting_transactions", "tx_number", "TRX")
	id, err := a.Store.InsertAndGetID(
		a.DB,
		`INSERT INTO accounting_transactions (tx_number, tx_date, tx_type, debit_account_id, credit_account_id, contact_id, amount, description, reference, receipt_image, created_by)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		txNumber, req.TxDate, req.TxType, req.DebitAccountID, req.CreditAccountID, req.ContactID, req.Amount, req.Description, strings.TrimSpace(req.Reference), strings.TrimSpace(req.ReceiptImage), userID,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Gagal menyimpan transaksi akuntansi: periksa akun/relasi yang dipilih")
		return
	}

	writeJSON(w, http.StatusCreated, "Transaksi akuntansi "+txNumber+" berhasil dicatat!", map[string]any{
		"id":        id,
		"tx_number": txNumber,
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
