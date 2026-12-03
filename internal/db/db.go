package db

import (
	"database/sql"
	_ "embed"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	_ "github.com/lib/pq"
	"golang.org/x/crypto/bcrypt"
	_ "modernc.org/sqlite"
)

//go:embed migrations/001_init.sql
var initSQLite string

//go:embed migrations/001_init_pg.sql
var initPG string

type Store struct {
	Conn       *sql.DB
	IsPostgres bool
}

func Open(databaseURL, sqlitePath string) (*Store, error) {
	if strings.TrimSpace(databaseURL) != "" {
		conn, err := sql.Open("postgres", databaseURL)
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
		if err := seedDefaultAdmin(store); err != nil {
			return nil, fmt.Errorf("seed default admin: %w", err)
		}
		return store, nil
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

	store := &Store{Conn: conn, IsPostgres: false}
	if err := seedDefaultAdmin(store); err != nil {
		return nil, fmt.Errorf("seed default admin: %w", err)
	}

	return store, nil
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
		s.Rebind(`INSERT INTO users (username, email, password_hash, full_name, role, auth_provider)
		 VALUES (?, ?, ?, ?, ?, ?)`),
		"admin", "admin@saldo-q.local", string(hash), "Administrator", "admin", "local",
	)
	return err
}
