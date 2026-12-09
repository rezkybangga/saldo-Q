package db

import (
	"database/sql"
	_ "embed"
	"encoding/json"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	_ "github.com/go-sql-driver/mysql"
	_ "github.com/lib/pq"
	"golang.org/x/crypto/bcrypt"
	_ "modernc.org/sqlite"
)

//go:embed migrations/001_init.sql
var initSQLite string

//go:embed migrations/001_init_pg.sql
var initPG string

//go:embed migrations/001_init_mysql.sql
var initMySQL string

//go:embed seed_agustus_2026.json
var seedAugust2026JSON []byte

const DefaultPegawaiMenus = `["dashboard","contacts","documents","gallery","esurat","assets","stock","fleet","deliveries"]`
const AllMenusJSON = `["dashboard","accounting","contacts","documents","gallery","esurat","assets","stock","fleet","deliveries","structural","users","settings"]`

type Store struct {
	Conn       *sql.DB
	IsPostgres bool
	IsMySQL    bool
}

func Open(databaseURL, sqlitePath string) (*Store, error) {
	trimmedURL := strings.TrimSpace(databaseURL)
	if trimmedURL != "" {
		lower := strings.ToLower(trimmedURL)
		if strings.HasPrefix(lower, "mysql://") || strings.Contains(trimmedURL, "@tcp(") {
			return openMySQL(trimmedURL)
		}
		return openPostgres(trimmedURL)
	}

	dir := filepath.Dir(sqlitePath)
	if dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return nil, fmt.Errorf("create db directory: %w", err)
		}
	}

	dsn := fmt.Sprintf("file:%s?_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)&_pragma=foreign_keys(ON)", sqlitePath)
	conn, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("open sqlite: %w", err)
	}

	conn.SetMaxOpenConns(1)
	if err := conn.Ping(); err != nil {
		return nil, fmt.Errorf("ping sqlite: %w", err)
	}

	if _, err := conn.Exec(initSQLite); err != nil {
		return nil, fmt.Errorf("run sqlite migration: %w", err)
	}

	store := &Store{Conn: conn}
	if err := finalizeInit(store); err != nil {
		return nil, err
	}
	return store, nil
}

func openPostgres(dsn string) (*Store, error) {
	conn, err := sql.Open("postgres", dsn)
	if err != nil {
		return nil, fmt.Errorf("open postgres: %w", err)
	}
	conn.SetMaxOpenConns(5)
	if err := conn.Ping(); err != nil {
		return nil, fmt.Errorf("ping postgres: %w", err)
	}
	if _, err := conn.Exec(initPG); err != nil {
		return nil, fmt.Errorf("run postgres migration: %w", err)
	}
	store := &Store{Conn: conn, IsPostgres: true}
	if err := finalizeInit(store); err != nil {
		return nil, err
	}
	return store, nil
}

func openMySQL(raw string) (*Store, error) {
	dsn, err := toMySQLDSN(raw)
	if err != nil {
		return nil, fmt.Errorf("invalid mysql/tidb url: %w", err)
	}
	conn, err := sql.Open("mysql", dsn)
	if err != nil {
		return nil, fmt.Errorf("open mysql/tidb: %w", err)
	}
	conn.SetMaxOpenConns(5)
	if err := conn.Ping(); err != nil {
		return nil, fmt.Errorf("ping mysql/tidb: %w", err)
	}
	if _, err := conn.Exec(initMySQL); err != nil {
		return nil, fmt.Errorf("run mysql/tidb migration: %w", err)
	}
	store := &Store{Conn: conn, IsMySQL: true}
	if err := finalizeInit(store); err != nil {
		return nil, err
	}
	return store, nil
}

func finalizeInit(store *Store) error {
	if err := ensureMigrations(store); err != nil {
		return fmt.Errorf("ensure migrations: %w", err)
	}
	if err := seedDefaultAdmin(store); err != nil {
		return fmt.Errorf("seed default admin: %w", err)
	}
	if err := seedDefaultStructural(store); err != nil {
		return fmt.Errorf("seed default structural: %w", err)
	}
	if err := seedDefaultContactCategories(store); err != nil {
		return fmt.Errorf("seed default contact categories: %w", err)
	}
	if err := seedAugust2026Ledger(store); err != nil {
		return fmt.Errorf("seed august 2026 ledger: %w", err)
	}
	return nil
}

func ensureMigrations(s *Store) error {
	if err := ensureColumn(s, "users", "status", "VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'"); err != nil {
		return err
	}
	if err := ensureColumn(s, "users", "allowed_menus", "VARCHAR(1000) NOT NULL DEFAULT '"+AllMenusJSON+"'"); err != nil {
		return err
	}
	if err := ensureColumn(s, "documents", "signed_title", "VARCHAR(191) NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	if err := ensureColumn(s, "company_assets", "plate_number", "VARCHAR(60) NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	platePhotoDef := "TEXT NOT NULL DEFAULT ''"
	if s.IsMySQL {
		platePhotoDef = "MEDIUMTEXT"
	}
	if err := ensureColumn(s, "company_assets", "plate_photo", platePhotoDef); err != nil {
		return err
	}
	if err := ensureColumn(s, "company_assets", "dispatch_status", "VARCHAR(30) NOT NULL DEFAULT 'STANDBY'"); err != nil {
		return err
	}
	if err := ensureColumn(s, "company_assets", "current_driver_id", "BIGINT"); err != nil {
		return err
	}
	if err := ensureColumn(s, "company_assets", "current_driver_name", "VARCHAR(191) NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	if err := ensureColumn(s, "company_assets", "current_destination", "VARCHAR(255) NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	if err := ensureColumn(s, "company_assets", "current_cargo", "VARCHAR(255) NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	if err := ensureColumn(s, "company_assets", "last_dispatch_at", "VARCHAR(40) NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	if err := ensureColumn(s, "structural_members", "duty_status", "VARCHAR(30) NOT NULL DEFAULT 'STANDBY'"); err != nil {
		return err
	}
	if err := ensureColumn(s, "structural_members", "current_vehicle_id", "BIGINT"); err != nil {
		return err
	}
	if err := ensureColumn(s, "structural_members", "current_vehicle_plate", "VARCHAR(60) NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	if err := ensureColumn(s, "structural_members", "current_destination", "VARCHAR(255) NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	if err := ensureColumn(s, "structural_members", "category_name", "VARCHAR(100) NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	if err := ensureColumn(s, "structural_members", "hierarchy_level", "INT NOT NULL DEFAULT 3"); err != nil {
		return err
	}
	structPhotoDef := "TEXT NOT NULL DEFAULT ''"
	if s.IsMySQL {
		structPhotoDef = "MEDIUMTEXT"
	}
	if err := ensureColumn(s, "structural_members", "photo_url", structPhotoDef); err != nil {
		return err
	}
	_, _ = s.Conn.Exec(`UPDATE structural_members SET category_name = CASE WHEN position_type = 'DIREKTUR' THEN 'Direktur' ELSE 'Pegawai Admin' END, hierarchy_level = CASE WHEN position_type = 'DIREKTUR' THEN 1 ELSE 3 END WHERE COALESCE(category_name, '') = ''`)
	if err := ensureColumn(s, "document_items", "stock_item_id", "BIGINT"); err != nil {
		return err
	}
	if err := ensureColumn(s, "document_items", "item_date", "VARCHAR(60) NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	if err := ensureColumn(s, "documents", "dp1", "DOUBLE PRECISION NOT NULL DEFAULT 0"); err != nil {
		return err
	}
	if err := ensureColumn(s, "documents", "dp2", "DOUBLE PRECISION NOT NULL DEFAULT 0"); err != nil {
		return err
	}
	if err := ensureColumn(s, "documents", "purchaser_name", "VARCHAR(191) NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	if err := ensureColumn(s, "documents", "seller_name", "VARCHAR(191) NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	weighDef := "TEXT NOT NULL DEFAULT '[]'"
	if s.IsMySQL {
		weighDef = "MEDIUMTEXT"
	}
	if err := ensureColumn(s, "documents", "weighing_records_json", weighDef); err != nil {
		return err
	}
	receiptDef := "TEXT NOT NULL DEFAULT ''"
	if s.IsMySQL {
		receiptDef = "MEDIUMTEXT"
		_, _ = s.Conn.Exec(`ALTER TABLE users MODIFY COLUMN avatar_url MEDIUMTEXT`)
	}
	if err := ensureColumn(s, "accounting_transactions", "receipt_image", receiptDef); err != nil {
		return err
	}
	if err := ensureColumn(s, "accounting_transactions", "qty_text", "VARCHAR(60) NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	if err := ensureColumn(s, "accounting_transactions", "unit_price_text", "VARCHAR(80) NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	if err := ensureColumn(s, "accounting_transactions", "tax_category", "VARCHAR(60) NOT NULL DEFAULT ''"); err != nil {
		return err
	}
	if err := ensureColumn(s, "company_settings", "august_2026_seeded", "INT NOT NULL DEFAULT 0"); err != nil {
		return err
	}
	if err := ensureAccountingTxTypeConstraint(s); err != nil {
		return err
	}
	// Normalize legacy 'admin' / 'superadmin' role to 'administrator'
	_, _ = s.Conn.Exec(`UPDATE users SET role = 'administrator' WHERE role IN ('admin', 'superadmin')`)
	return nil
}

func ensureAccountingTxTypeConstraint(s *Store) error {
	if s.IsMySQL {
		_, _ = s.Conn.Exec(`ALTER TABLE accounting_transactions MODIFY COLUMN tx_type VARCHAR(30) NOT NULL`)
		return nil
	}
	if s.IsPostgres {
		_, _ = s.Conn.Exec(`ALTER TABLE accounting_transactions DROP CONSTRAINT IF EXISTS accounting_transactions_tx_type_check`)
		_, _ = s.Conn.Exec(`ALTER TABLE accounting_transactions ADD CONSTRAINT accounting_transactions_tx_type_check CHECK (tx_type IN ('OPENING_BALANCE', 'INCOME', 'EXPENSE', 'TRANSFER'))`)
		return nil
	}
	var createSQL string
	if err := s.Conn.QueryRow(`SELECT COALESCE(sql, '') FROM sqlite_master WHERE type = 'table' AND name = 'accounting_transactions'`).Scan(&createSQL); err != nil {
		return nil
	}
	if strings.Contains(createSQL, "OPENING_BALANCE") {
		return nil
	}
	_, _ = s.Conn.Exec(`PRAGMA foreign_keys = OFF`)
	defer func() { _, _ = s.Conn.Exec(`PRAGMA foreign_keys = ON`) }()
	tx, err := s.Conn.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	stmts := []string{
		`CREATE TABLE accounting_transactions_new (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			tx_number TEXT NOT NULL UNIQUE,
			tx_date TEXT NOT NULL,
			tx_type TEXT NOT NULL CHECK (tx_type IN ('OPENING_BALANCE', 'INCOME', 'EXPENSE', 'TRANSFER')),
			debit_account_id INTEGER NOT NULL,
			credit_account_id INTEGER NOT NULL,
			contact_id INTEGER,
			amount REAL NOT NULL CHECK (amount > 0),
			description TEXT NOT NULL,
			qty_text TEXT NOT NULL DEFAULT '',
			unit_price_text TEXT NOT NULL DEFAULT '',
			tax_category TEXT NOT NULL DEFAULT '',
			reference TEXT NOT NULL DEFAULT '',
			receipt_image TEXT NOT NULL DEFAULT '',
			created_by INTEGER,
			created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (debit_account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
			FOREIGN KEY (credit_account_id) REFERENCES accounts(id) ON DELETE RESTRICT,
			FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL,
			FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
		)`,
		`INSERT INTO accounting_transactions_new (id, tx_number, tx_date, tx_type, debit_account_id, credit_account_id, contact_id, amount, description, qty_text, unit_price_text, tax_category, reference, receipt_image, created_by, created_at)
		 SELECT id, tx_number, tx_date, tx_type, debit_account_id, credit_account_id, contact_id, amount, description, COALESCE(qty_text, ''), COALESCE(unit_price_text, ''), COALESCE(tax_category, ''), reference, COALESCE(receipt_image, ''), created_by, created_at
		 FROM accounting_transactions`,
		`DROP TABLE accounting_transactions`,
		`ALTER TABLE accounting_transactions_new RENAME TO accounting_transactions`,
		`CREATE INDEX IF NOT EXISTS idx_tx_date ON accounting_transactions(tx_date)`,
	}
	for _, st := range stmts {
		if _, err := tx.Exec(st); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func ensureColumn(s *Store, table, column, colDef string) error {
	exists, err := columnExists(s, table, column)
	if err != nil || exists {
		return err
	}
	_, err = s.Conn.Exec(fmt.Sprintf(`ALTER TABLE %s ADD COLUMN %s %s`, table, column, colDef))
	return err
}

func columnExists(s *Store, table, column string) (bool, error) {
	if s.IsPostgres {
		var count int
		err := s.Conn.QueryRow(
			`SELECT COUNT(*) FROM information_schema.columns WHERE table_name = $1 AND column_name = $2`,
			table, column,
		).Scan(&count)
		return count > 0, err
	}
	if s.IsMySQL {
		var count int
		err := s.Conn.QueryRow(
			`SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
			table, column,
		).Scan(&count)
		return count > 0, err
	}
	rows, err := s.Conn.Query(fmt.Sprintf(`PRAGMA table_info(%s)`, table))
	if err != nil {
		return false, err
	}
	defer rows.Close()
	for rows.Next() {
		var cid int
		var name, ctype string
		var notnull, pk int
		var dflt sql.NullString
		if err := rows.Scan(&cid, &name, &ctype, &notnull, &dflt, &pk); err == nil && name == column {
			return true, nil
		}
	}
	return false, nil
}

func toMySQLDSN(raw string) (string, error) {
	if strings.Contains(raw, "@tcp(") {
		if !strings.Contains(raw, "multiStatements=") {
			sep := "?"
			if strings.Contains(raw, "?") {
				sep = "&"
			}
			raw += sep + "multiStatements=true"
		}
		return raw, nil
	}

	u, err := url.Parse(raw)
	if err != nil {
		return "", err
	}
	user := u.User.Username()
	pass, _ := u.User.Password()
	host := u.Host
	if !strings.Contains(host, ":") {
		host += ":4000"
	}
	dbName := strings.TrimPrefix(u.Path, "/")
	if dbName == "" {
		dbName = "test"
	}

	q := u.Query()
	if q.Get("tls") == "" && (strings.Contains(host, "tidbcloud.com") || q.Get("ssl-mode") != "") {
		q.Set("tls", "true")
	}
	q.Del("ssl-mode")
	q.Set("multiStatements", "true")

	return fmt.Sprintf("%s:%s@tcp(%s)/%s?%s", user, pass, host, dbName, q.Encode()), nil
}

// Rebind converts '?' placeholders to '$1, $2, ...' when running against PostgreSQL.
func (s *Store) Rebind(query string) string {
	if !s.IsPostgres {
		return query
	}
	var b strings.Builder
	b.Grow(len(query) + 16)
	idx := 1
	for i := 0; i < len(query); i++ {
		if query[i] == '?' {
			b.WriteByte('$')
			b.WriteString(strconv.Itoa(idx))
			idx++
		} else {
			b.WriteByte(query[i])
		}
	}
	return b.String()
}

type execQuerier interface {
	Exec(query string, args ...any) (sql.Result, error)
	QueryRow(query string, args ...any) *sql.Row
}

func (s *Store) InsertAndGetID(q execQuerier, query string, args ...any) (int64, error) {
	if s.IsPostgres {
		var id int64
		err := q.QueryRow(s.Rebind(query)+" RETURNING id", args...).Scan(&id)
		return id, err
	}
	res, err := q.Exec(query, args...)
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

func seedDefaultAdmin(s *Store) error {
	var count int
	if err := s.Conn.QueryRow(`SELECT COUNT(*) FROM users`).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	hash, err := bcrypt.GenerateFromPassword([]byte("admin123"), bcrypt.DefaultCost)
	if err != nil {
		return err
	}

	_, err = s.Conn.Exec(
		s.Rebind(`INSERT INTO users (username, email, password_hash, full_name, role, status, allowed_menus, auth_provider)
		 VALUES (?, ?, ?, ?, 'administrator', 'ACTIVE', ?, 'local')`),
		"admin", "admin@saldo-q.local", string(hash), "Administrator", AllMenusJSON,
	)
	return err
}

func seedDefaultStructural(s *Store) error {
	var count int
	if err := s.Conn.QueryRow(`SELECT COUNT(*) FROM structural_members`).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	leaderName := "Administrator"
	leaderTitle := "Direktur"
	_ = s.Conn.QueryRow(`SELECT leader_name, leader_title FROM company_settings WHERE id = 1`).Scan(&leaderName, &leaderTitle)

	_, err := s.Conn.Exec(
		s.Rebind(`INSERT INTO structural_members (full_name, position_type, position_title, is_active) VALUES (?, 'DIREKTUR', ?, 1)`),
		leaderName, leaderTitle,
	)
	return err
}

func seedDefaultContactCategories(s *Store) error {
	var count int
	if err := s.Conn.QueryRow(`SELECT COUNT(*) FROM contact_categories`).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	defaults := []struct {
		name  string
		color string
	}{
		{"Pelanggan", "building"},
		{"Vendor", "briefcase"},
		{"Instansi", "landmark"},
	}
	for _, d := range defaults {
		if _, err := s.Conn.Exec(
			s.Rebind(`INSERT INTO contact_categories (name, color, is_default) VALUES (?, ?, 0)`),
			d.name, d.color,
		); err != nil {
			return err
		}
	}
	return nil
}

type augSeedRow struct {
	TxNumber      string  `json:"tx_number"`
	TxDate        string  `json:"tx_date"`
	TxType        string  `json:"tx_type"`
	AccountCode   string  `json:"account_code"`
	Amount        float64 `json:"amount"`
	Description   string  `json:"description"`
	QtyText       string  `json:"qty_text"`
	UnitPriceText string  `json:"unit_price_text"`
	TaxCategory   string  `json:"tax_category"`
	Reference     string  `json:"reference"`
}

func seedAugust2026Ledger(s *Store) error {
	var seeded int
	if err := s.Conn.QueryRow(`SELECT COALESCE(august_2026_seeded, 0) FROM company_settings WHERE id = 1`).Scan(&seeded); err == nil && seeded == 1 {
		return nil
	}

	var rows []augSeedRow
	if err := json.Unmarshal(seedAugust2026JSON, &rows); err != nil || len(rows) == 0 {
		return err
	}

	accMap := map[string]int64{}
	accRows, err := s.Conn.Query(`SELECT id, code FROM accounts`)
	if err != nil {
		return err
	}
	for accRows.Next() {
		var id int64
		var code string
		if err := accRows.Scan(&id, &code); err == nil {
			accMap[code] = id
		}
	}
	accRows.Close()

	bankID := accMap["1102"]
	if bankID == 0 {
		bankID = accMap["1101"]
	}
	if bankID == 0 {
		return nil
	}

	tx, err := s.Conn.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	const chunkSize = 80
	for start := 0; start < len(rows); start += chunkSize {
		end := start + chunkSize
		if end > len(rows) {
			end = len(rows)
		}
		chunk := rows[start:end]

		var placeholders []string
		var args []any
		for _, r := range chunk {
			otherID := accMap[r.AccountCode]
			if otherID == 0 {
				otherID = bankID
			}
			var debitID, creditID int64
			if r.TxType == "EXPENSE" {
				debitID = otherID
				creditID = bankID
			} else {
				debitID = bankID
				creditID = otherID
			}
			placeholders = append(placeholders, "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
			args = append(args, r.TxNumber, r.TxDate, r.TxType, debitID, creditID, r.Amount, r.Description, r.QtyText, r.UnitPriceText, r.TaxCategory, r.Reference)
		}

		prefix := "INSERT INTO accounting_transactions (tx_number, tx_date, tx_type, debit_account_id, credit_account_id, amount, description, qty_text, unit_price_text, tax_category, reference) VALUES "
		suffix := ""
		if s.IsPostgres {
			suffix = " ON CONFLICT (tx_number) DO NOTHING"
		} else if s.IsMySQL {
			prefix = "INSERT IGNORE INTO accounting_transactions (tx_number, tx_date, tx_type, debit_account_id, credit_account_id, amount, description, qty_text, unit_price_text, tax_category, reference) VALUES "
		} else {
			prefix = "INSERT OR IGNORE INTO accounting_transactions (tx_number, tx_date, tx_type, debit_account_id, credit_account_id, amount, description, qty_text, unit_price_text, tax_category, reference) VALUES "
		}

		query := s.Rebind(prefix + strings.Join(placeholders, ",") + suffix)
		if _, err := tx.Exec(query, args...); err != nil {
			return err
		}
	}

	if _, err := tx.Exec(`UPDATE company_settings SET august_2026_seeded = 1 WHERE id = 1`); err != nil {
		return err
	}
	return tx.Commit()
}
