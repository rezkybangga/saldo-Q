package handlers

import (
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"saldo-q/internal/auth"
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
	ym := time.Now().Format("200601")
	likePattern := fmt.Sprintf("%s-%s-%%", prefix, ym)
	var count int
	query := a.q(fmt.Sprintf(`SELECT COUNT(*) FROM %s WHERE %s LIKE ?`, table, col))
	_ = a.DB.QueryRow(query, likePattern).Scan(&count)
	return fmt.Sprintf("%s-%s-%04d", prefix, ym, count+1)
}

func (a *App) saveUploadedImage(file multipart.File, header *multipart.FileHeader, subDir, prefix string, maxBytes int64) (string, error) {
	ext := strings.ToLower(filepath.Ext(header.Filename))
	mimeType := ""
	switch ext {
	case ".jpg", ".jpeg":
		mimeType = "image/jpeg"
	case ".png":
		mimeType = "image/png"
	case ".webp":
		mimeType = "image/webp"
	case ".gif":
		mimeType = "image/gif"
	default:
		return "", fmt.Errorf("format file '%s' harus berupa gambar (.jpg, .jpeg, .png, .webp, .gif)", header.Filename)
	}

	if maxBytes <= 0 {
		maxBytes = 2 * 1024 * 1024
	}

	if a.Cfg.IsVercel {
		raw, err := io.ReadAll(io.LimitReader(file, maxBytes+1))
		if err != nil {
			return "", fmt.Errorf("gagal membaca file gambar")
		}
		if int64(len(raw)) > maxBytes {
			return "", fmt.Errorf("ukuran file gambar di Vercel maksimal %dMB", maxBytes/(1024*1024))
		}
		return fmt.Sprintf("data:%s;base64,%s", mimeType, base64.StdEncoding.EncodeToString(raw)), nil
	}

	targetDir := filepath.Join(a.Cfg.UploadDir, subDir)
	if err := os.MkdirAll(targetDir, 0o755); err != nil {
		return "", fmt.Errorf("gagal menyiapkan folder upload")
	}

	randSuffix, _ := auth.RandomState()
	if len(randSuffix) > 10 {
		randSuffix = randSuffix[:10]
	}
	fileName := fmt.Sprintf("%s_%d_%s%s", prefix, time.Now().Unix(), randSuffix, ext)
	diskPath := filepath.Join(targetDir, fileName)

	dst, err := os.Create(diskPath)
	if err != nil {
		return "", fmt.Errorf("gagal menyimpan file gambar")
	}
	defer dst.Close()

	if _, err := io.Copy(dst, file); err != nil {
		return "", fmt.Errorf("gagal menulis isi file gambar")
	}
	return "/uploads/" + subDir + "/" + fileName, nil
}

func (a *App) removeLocalUploadFile(filePath, subDir string) {
	prefix := "/uploads/" + subDir + "/"
	if strings.HasPrefix(filePath, prefix) {
		name := filepath.Base(filePath)
		if name != "" && name != "." {
			_ = os.Remove(filepath.Join(a.Cfg.UploadDir, subDir, name))
		}
	}
}
