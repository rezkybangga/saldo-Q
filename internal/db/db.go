package db

import (
	"database/sql"
	_ "embed"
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

const DefaultPegawaiMenus = `["dashboard","contacts","documents","gallery","esurat","assets","stock","fleet"]`
const AllMenusJSON = `["dashboard","accounting","contacts","documents","gallery","esurat","assets","stock","fleet","structural","users","settings"]`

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
	if err := ensureColumn(s, "document_items", "stock_item_id", "BIGINT"); err != nil {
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
	// Normalize legacy 'admin' / 'superadmin' role to 'administrator'
	_, _ = s.Conn.Exec(`UPDATE users SET role = 'administrator' WHERE role IN ('admin', 'superadmin')`)
	return nil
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
