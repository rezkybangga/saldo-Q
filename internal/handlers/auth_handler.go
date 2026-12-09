package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
	"time"

	"saldo-q/internal/auth"
	"saldo-q/internal/db"
	"saldo-q/internal/models"
)

const oauthStateCookie = "saldoq_oauth_state"

var allMenuIDs = []string{
	"dashboard",
	"accounting",
	"contacts",
	"documents",
	"gallery",
	"esurat",
	"assets",
	"stock",
	"fleet",
	"deliveries",
	"structural",
	"users",
	"settings",
}

func isAdminRole(role string) bool {
	r := strings.ToLower(strings.TrimSpace(role))
	return r == "administrator" || r == "admin"
}

func normalizeRole(role string) string {
	r := strings.ToLower(strings.TrimSpace(role))
	if r == "" {
		return "pegawai"
	}
	if r == "admin" || r == "superadmin" {
		return "administrator"
	}
	return r
}

func parseAllowedMenus(raw, role string) []string {
	if isAdminRole(role) {
		out := make([]string, len(allMenuIDs))
		copy(out, allMenuIDs)
		return out
	}
	var menus []string
	if strings.TrimSpace(raw) != "" {
		_ = json.Unmarshal([]byte(raw), &menus)
	}
	if menus == nil {
		menus = []string{}
	}
	return menus
}

func (a *App) AuthProviders(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, "", map[string]any{
		"google_enabled": a.Cfg.GoogleOAuthEnabled(),
	})
}

func (a *App) Me(w http.ResponseWriter, r *http.Request) {
	claims, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "Belum login")
		return
	}

	var u models.User
	var email, avatar, menusRaw sql.NullString
	err := a.DB.QueryRow(
		a.q(`SELECT id, username, email, full_name, role, status, allowed_menus, auth_provider, avatar_url, created_at
		 FROM users WHERE id = ?`),
		claims.UserID,
	).Scan(&u.ID, &u.Username, &email, &u.FullName, &u.Role, &u.Status, &menusRaw, &u.AuthProvider, &avatar, &u.CreatedAt)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "Akun tidak ditemukan")
		return
	}
	if strings.ToUpper(u.Status) != "ACTIVE" {
		auth.ClearSessionCookie(w)
		writeError(w, http.StatusForbidden, "Akun Anda belum aktif atau sedang menunggu verifikasi Administrator")
		return
	}
	u.Role = normalizeRole(u.Role)
	u.Email = email.String
	u.AvatarURL = avatar.String
	u.AllowedMenus = parseAllowedMenus(menusRaw.String, u.Role)

	writeJSON(w, http.StatusOK, "", u)
}

func (a *App) Login(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data login tidak valid")
		return
	}

	req.Username = strings.TrimSpace(req.Username)
	if req.Username == "" || req.Password == "" {
		writeError(w, http.StatusBadRequest, "Username dan password wajib diisi")
		return
	}

	var u models.User
	var passwordHash, email, avatar, menusRaw sql.NullString

	err := a.DB.QueryRow(
		a.q(`SELECT id, username, email, password_hash, full_name, role, status, allowed_menus, auth_provider, avatar_url, created_at
		 FROM users WHERE username = ? OR email = ? LIMIT 1`),
		req.Username, req.Username,
	).Scan(&u.ID, &u.Username, &email, &passwordHash, &u.FullName, &u.Role, &u.Status, &menusRaw, &u.AuthProvider, &avatar, &u.CreatedAt)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "Username atau password salah")
		return
	}

	if !auth.CheckPassword(passwordHash.String, req.Password) {
		writeError(w, http.StatusUnauthorized, "Username atau password salah")
		return
	}

	statusUpper := strings.ToUpper(strings.TrimSpace(u.Status))
	if statusUpper == "PENDING" {
		writeError(w, http.StatusForbidden, "Akun Anda belum aktif — sedang menunggu verifikasi dan approval dari Administrator.")
		return
	}
	if statusUpper == "REJECTED" {
		writeError(w, http.StatusForbidden, "Pengajuan pembuatan akun Anda tidak diizinkan (ditolak) oleh Administrator.")
		return
	}
	if statusUpper != "ACTIVE" {
		writeError(w, http.StatusForbidden, "Akun Anda belum diizinkan aktif oleh Administrator.")
		return
	}

	u.Role = normalizeRole(u.Role)
	u.Email = email.String
	u.AvatarURL = avatar.String
	u.AllowedMenus = parseAllowedMenus(menusRaw.String, u.Role)

	token, err := auth.SignToken(auth.Claims{
		UserID:   u.ID,
		Username: u.Username,
		Role:     u.Role,
		Exp:      time.Now().Add(7 * 24 * time.Hour).Unix(),
	}, a.Cfg.SessionSecret)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal membuat sesi login")
		return
	}

	auth.SetSessionCookie(w, token)
	writeJSON(w, http.StatusOK, "Login berhasil! Selamat datang, "+u.FullName, u)
}

func (a *App) Register(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Username string `json:"username"`
		Password string `json:"password"`
		FullName string `json:"full_name"`
		Email    string `json:"email"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data pendaftaran tidak valid")
		return
	}

	req.Username = strings.TrimSpace(req.Username)
	req.FullName = strings.TrimSpace(req.FullName)
	req.Email = strings.TrimSpace(req.Email)
	if req.Username == "" || len(req.Password) < 6 {
		writeError(w, http.StatusBadRequest, "Username wajib diisi dan password minimal 6 karakter")
		return
	}
	if req.FullName == "" {
		req.FullName = req.Username
	}

	hash, err := auth.HashPassword(req.Password)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memproses password")
		return
	}

	var emailVal any
	if req.Email != "" {
		emailVal = req.Email
	}

	id, err := a.Store.InsertAndGetID(
		a.DB,
		`INSERT INTO users (username, email, password_hash, full_name, role, status, allowed_menus, auth_provider)
		 VALUES (?, ?, ?, ?, 'pegawai', 'PENDING', ?, 'local')`,
		req.Username, emailVal, hash, req.FullName, db.DefaultPegawaiMenus,
	)
	if err != nil {
		writeError(w, http.StatusConflict, "Username atau email sudah terdaftar")
		return
	}

	writeJSON(w, http.StatusCreated, "Pengajuan pembuatan akun berhasil dikirim! Menunggu verifikasi dan approval Administrator.", map[string]any{
		"id":        id,
		"username":  req.Username,
		"full_name": req.FullName,
		"status":    "PENDING",
	})
}

func (a *App) Logout(w http.ResponseWriter, r *http.Request) {
	auth.ClearSessionCookie(w)
	writeJSON(w, http.StatusOK, "Berhasil keluar dari aplikasi", nil)
}

func (a *App) ChangePassword(w http.ResponseWriter, r *http.Request) {
	claims, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "Belum login")
		return
	}

	var req struct {
		OldPassword string `json:"old_password"`
		NewPassword string `json:"new_password"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data tidak valid")
		return
	}
	if len(req.NewPassword) < 6 {
		writeError(w, http.StatusBadRequest, "Password baru minimal 6 karakter")
		return
	}

	var currentHash sql.NullString
	var provider string
	if err := a.DB.QueryRow(a.q(`SELECT password_hash, auth_provider FROM users WHERE id = ?`), claims.UserID).
		Scan(&currentHash, &provider); err != nil {
		writeError(w, http.StatusNotFound, "Akun tidak ditemukan")
		return
	}

	if currentHash.String != "" && !auth.CheckPassword(currentHash.String, req.OldPassword) {
		writeError(w, http.StatusBadRequest, "Password lama tidak sesuai")
		return
	}

	newHash, err := auth.HashPassword(req.NewPassword)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengenkripsi password")
		return
	}

	if _, err := a.DB.Exec(a.q(`UPDATE users SET password_hash = ? WHERE id = ?`), newHash, claims.UserID); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memperbarui password")
		return
	}

	writeJSON(w, http.StatusOK, "Password berhasil diperbarui", nil)
}

func (a *App) GoogleLogin(w http.ResponseWriter, r *http.Request) {
	if !a.Cfg.GoogleOAuthEnabled() {
		target := a.frontendTarget() + "?auth_error=" + url.QueryEscape("Login Google belum dikonfigurasi. Isi GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET di environment.")
		http.Redirect(w, r, target, http.StatusTemporaryRedirect)
		return
	}

	state, err := auth.RandomState()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal membuat state OAuth")
		return
	}

	http.SetCookie(w, &http.Cookie{
		Name:     oauthStateCookie,
		Value:    state,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   600,
	})

	redirectURI := a.googleRedirectURL(r)
	authURL := auth.BuildGoogleAuthURL(a.Cfg.GoogleClientID, redirectURI, state)
	http.Redirect(w, r, authURL, http.StatusTemporaryRedirect)
}

func (a *App) GoogleCallback(w http.ResponseWriter, r *http.Request) {
	redirectBase := a.frontendTarget()

	if errMsg := r.URL.Query().Get("error"); errMsg != "" {
		http.Redirect(w, r, redirectBase+"?auth_error="+url.QueryEscape("Login Google dibatalkan: "+errMsg), http.StatusTemporaryRedirect)
		return
	}

	stateCookie, err := r.Cookie(oauthStateCookie)
	stateParam := r.URL.Query().Get("state")
	if err != nil || stateCookie.Value == "" || stateCookie.Value != stateParam {
		http.Redirect(w, r, redirectBase+"?auth_error="+url.QueryEscape("Validasi keamanan OAuth state gagal"), http.StatusTemporaryRedirect)
		return
	}

	http.SetCookie(w, &http.Cookie{
		Name:   oauthStateCookie,
		Value:  "",
		Path:   "/",
		MaxAge: -1,
	})

	code := r.URL.Query().Get("code")
	if code == "" {
		http.Redirect(w, r, redirectBase+"?auth_error="+url.QueryEscape("Kode otorisasi Google tidak ditemukan"), http.StatusTemporaryRedirect)
		return
	}

	info, err := auth.ExchangeGoogleCode(a.Cfg.GoogleClientID, a.Cfg.GoogleClientSecret, a.googleRedirectURL(r), code)
	if err != nil {
		http.Redirect(w, r, redirectBase+"?auth_error="+url.QueryEscape("Gagal verifikasi akun Google: "+err.Error()), http.StatusTemporaryRedirect)
		return
	}

	var userID int64
	var username, role, status string

	err = a.DB.QueryRow(
		a.q(`SELECT id, username, role, status FROM users WHERE google_id = ? OR email = ? LIMIT 1`),
		info.Sub, info.Email,
	).Scan(&userID, &username, &role, &status)

	if err == sql.ErrNoRows {
		username = strings.Split(info.Email, "@")[0]
		var existing int
		if err := a.DB.QueryRow(a.q(`SELECT COUNT(*) FROM users WHERE username = ?`), username).Scan(&existing); err == nil && existing > 0 {
			suffix := info.Sub
			if len(suffix) > 4 {
				suffix = suffix[len(suffix)-4:]
			}
			username = username + "_" + suffix
		}
		fullName := info.Name
		if fullName == "" {
			fullName = username
		}

		// If active administrator already exists, new Google registrations require admin verification
		var activeAdmins int
		_ = a.DB.QueryRow(`SELECT COUNT(*) FROM users WHERE role IN ('administrator', 'admin') AND status = 'ACTIVE'`).Scan(&activeAdmins)
		newRole := "pegawai"
		newStatus := "PENDING"
		newMenus := db.DefaultPegawaiMenus
		if activeAdmins == 0 {
			newRole = "administrator"
			newStatus = "ACTIVE"
			newMenus = db.AllMenusJSON
		}

		var insErr error
		userID, insErr = a.Store.InsertAndGetID(
			a.DB,
			`INSERT INTO users (username, email, full_name, role, status, allowed_menus, auth_provider, google_id, avatar_url)
			 VALUES (?, ?, ?, ?, ?, ?, 'google', ?, ?)`,
			username, info.Email, fullName, newRole, newStatus, newMenus, info.Sub, info.Picture,
		)
		if insErr != nil {
			http.Redirect(w, r, redirectBase+"?auth_error="+url.QueryEscape("Gagal menyimpan pengguna Google"), http.StatusTemporaryRedirect)
			return
		}
		role = newRole
		status = newStatus
	} else if err == nil {
		_, _ = a.DB.Exec(
			a.q(`UPDATE users SET google_id = ?, avatar_url = COALESCE(NULLIF(?, ''), avatar_url) WHERE id = ?`),
			info.Sub, info.Picture, userID,
		)
	} else {
		http.Redirect(w, r, redirectBase+"?auth_error="+url.QueryEscape("Kesalahan database saat login Google"), http.StatusTemporaryRedirect)
		return
	}

	statusUpper := strings.ToUpper(strings.TrimSpace(status))
	if statusUpper == "PENDING" {
		http.Redirect(w, r, redirectBase+"?auth_error="+url.QueryEscape("Akun Google ("+info.Email+") berhasil terdaftar dan sedang menunggu verifikasi Administrator."), http.StatusTemporaryRedirect)
		return
	}
	if statusUpper == "REJECTED" {
		http.Redirect(w, r, redirectBase+"?auth_error="+url.QueryEscape("Akun Google ("+info.Email+") ditolak oleh Administrator."), http.StatusTemporaryRedirect)
		return
	}

	role = normalizeRole(role)
	token, err := auth.SignToken(auth.Claims{
		UserID:   userID,
		Username: username,
		Role:     role,
		Exp:      time.Now().Add(7 * 24 * time.Hour).Unix(),
	}, a.Cfg.SessionSecret)
	if err != nil {
		http.Redirect(w, r, redirectBase+"?auth_error="+url.QueryEscape("Gagal membuat sesi login Google"), http.StatusTemporaryRedirect)
		return
	}

	auth.SetSessionCookie(w, token)
	http.Redirect(w, r, redirectBase+"?auth=google_success", http.StatusTemporaryRedirect)
}

func (a *App) googleRedirectURL(r *http.Request) string {
	if a.Cfg.GoogleRedirectURL != "" {
		return a.Cfg.GoogleRedirectURL
	}
	scheme := "https"
	if proto := strings.TrimSpace(r.Header.Get("X-Forwarded-Proto")); proto != "" {
		scheme = proto
	} else if r.TLS == nil && strings.HasPrefix(r.Host, "localhost") {
		scheme = "http"
	}
	host := strings.TrimSpace(r.Header.Get("X-Forwarded-Host"))
	if host == "" {
		host = r.Host
	}
	return scheme + "://" + host + "/api/auth/google/callback"
}

func (a *App) frontendTarget() string {
	if a.Cfg.IsVercel {
		return "/"
	}
	if a.Cfg.FrontendURL != "" {
		return strings.TrimRight(a.Cfg.FrontendURL, "/") + "/"
	}
	return "/"
}
