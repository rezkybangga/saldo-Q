package handlers

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"saldo-q/internal/config"
	"saldo-q/internal/db"
)

type App struct {
	Store *db.Store
	DB    *sql.DB
	Cfg   config.Config
}

func NewApp(store *db.Store, cfg config.Config) *App {
	return &App{
		Store: store,
		DB:    store.Conn,
		Cfg:   cfg,
	}
}

func (a *App) q(query string) string {
	return a.Store.Rebind(query)
}

type APIResponse struct {
	Success bool   `json:"success"`
	Message string `json:"message,omitempty"`
	Data    any    `json:"data,omitempty"`
}

func writeJSON(w http.ResponseWriter, status int, message string, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(APIResponse{
		Success: status >= 200 && status < 300,
		Message: message,
		Data:    data,
	})
}

func writeError(w http.ResponseWriter, status int, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(APIResponse{
		Success: false,
		Message: message,
	})
}

func decodeJSON(r *http.Request, dst any) error {
	dec := json.NewDecoder(r.Body)
	return dec.Decode(dst)
}

func parsePathID(r *http.Request) (int64, error) {
	idStr := r.PathValue("id")
	id, err := strconv.ParseInt(strings.TrimSpace(idStr), 10, 64)
	if err != nil || id <= 0 {
		return 0, fmt.Errorf("ID tidak valid")
	}
	return id, nil
}

func (a *App) generateCode(table, col, prefix string) string {
	return a.generateCodeOn(a.DB, table, col, prefix)
}

func (a *App) generateCodeOn(q interface {
	QueryRow(query string, args ...any) *sql.Row
}, table, col, prefix string) string {
	ym := time.Now().Format("200601")
	likePattern := fmt.Sprintf("%s-%s-%%", prefix, ym)
	var count int
	query := a.q(fmt.Sprintf(`SELECT COUNT(*) FROM %s WHERE %s LIKE ?`, table, col))
	_ = q.QueryRow(query, likePattern).Scan(&count)
	return fmt.Sprintf("%s-%s-%04d", prefix, ym, count+1)
}
