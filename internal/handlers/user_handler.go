package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strings"

	"saldo-q/internal/auth"
	"saldo-q/internal/models"
)

func (a *App) requireAdministrator(w http.ResponseWriter, r *http.Request) (auth.Claims, bool) {
	claims, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "Belum login")
		return claims, false
	}

	var role, status string
	if err := a.DB.QueryRow(a.q(`SELECT role, status FROM users WHERE id = ?`), claims.UserID).Scan(&role, &status); err != nil {
		writeError(w, http.StatusUnauthorized, "Akun tidak ditemukan")
		return claims, false
	}

	if !isAdminRole(role) || strings.ToUpper(status) != "ACTIVE" {
		writeError(w, http.StatusForbidden, "Akses ditolak: menu ini khusus Administrator.")
		return claims, false
	}
	return claims, true
}

func (a *App) ListUsers(w http.ResponseWriter, r *http.Request) {
	if _, ok := a.requireAdministrator(w, r); !ok {
		return
	}

	rows, err := a.DB.Query(`
		SELECT id, username, email, full_name, role, status, allowed_menus, auth_provider, avatar_url, created_at
		FROM users
		ORDER BY CASE WHEN status = 'PENDING' THEN 0 ELSE 1 END, id DESC
	`)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil daftar pengguna")
		return
	}
	defer rows.Close()

	list := []models.User{}
	for rows.Next() {
		var u models.User
		var email, avatar, menusRaw sql.NullString
		if err := rows.Scan(
			&u.ID, &u.Username, &email, &u.FullName, &u.Role, &u.Status, &menusRaw,
			&u.AuthProvider, &avatar, &u.CreatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "Gagal membaca data pengguna")
			return
		}
		u.Role = normalizeRole(u.Role)
		u.Email = email.String
		u.AvatarURL = avatar.String
		u.AllowedMenus = parseAllowedMenus(menusRaw.String, u.Role)
		list = append(list, u)
	}

	writeJSON(w, http.StatusOK, "", list)
}

func (a *App) CreateUser(w http.ResponseWriter, r *http.Request) {
	if _, ok := a.requireAdministrator(w, r); !ok {
		return
	}

	var req struct {
		Username     string   `json:"username"`
		Password     string   `json:"password"`
		FullName     string   `json:"full_name"`
		Email        string   `json:"email"`
		Role         string   `json:"role"`
		Status       string   `json:"status"`
		AllowedMenus []string `json:"allowed_menus"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data user tidak valid")
		return
	}

	req.Username = strings.TrimSpace(req.Username)
	req.FullName = strings.TrimSpace(req.FullName)
	req.Email = strings.TrimSpace(req.Email)
	req.Role = normalizeRole(req.Role)
	if req.Status == "" {
		req.Status = "ACTIVE"
	} else {
		req.Status = strings.ToUpper(strings.TrimSpace(req.Status))
	}

	if req.Username == "" || len(req.Password) < 6 || req.FullName == "" {
		writeError(w, http.StatusBadRequest, "Nama lengkap, username, dan password (min. 6 karakter) wajib diisi")
		return
	}

	hash, err := auth.HashPassword(req.Password)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memproses password")
		return
	}

	menus := req.AllowedMenus
	if isAdminRole(req.Role) {
		menus = allMenuIDs
	}
	if menus == nil {
		menus = []string{"dashboard"}
	}
	menusBytes, _ := json.Marshal(menus)

	var emailVal any
	if req.Email != "" {
		emailVal = req.Email
	}

	id, err := a.Store.InsertAndGetID(
		a.DB,
		`INSERT INTO users (username, email, password_hash, full_name, role, status, allowed_menus, auth_provider)
		 VALUES (?, ?, ?, ?, ?, ?, ?, 'local')`,
		req.Username, emailVal, hash, req.FullName, req.Role, req.Status, string(menusBytes),
	)
	if err != nil {
		writeError(w, http.StatusConflict, "Username atau email sudah digunakan")
		return
	}

	writeJSON(w, http.StatusCreated, "Pengguna '"+req.FullName+"' berhasil ditambahkan!", map[string]any{"id": id})
}

func (a *App) UpdateUser(w http.ResponseWriter, r *http.Request) {
	claims, ok := a.requireAdministrator(w, r)
	if !ok {
		return
	}

	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var req struct {
		FullName     string   `json:"full_name"`
		Email        string   `json:"email"`
		Role         string   `json:"role"`
		Status       string   `json:"status"`
		AllowedMenus []string `json:"allowed_menus"`
		NewPassword  string   `json:"new_password"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data tidak valid")
		return
	}

	req.FullName = strings.TrimSpace(req.FullName)
	req.Email = strings.TrimSpace(req.Email)
	req.Role = normalizeRole(req.Role)
	req.Status = strings.ToUpper(strings.TrimSpace(req.Status))

	if req.FullName == "" {
		writeError(w, http.StatusBadRequest, "Nama lengkap wajib diisi")
		return
	}
	if id == claims.UserID && (!isAdminRole(req.Role) || req.Status != "ACTIVE") {
		writeError(w, http.StatusBadRequest, "Anda tidak dapat menurunkan role atau menonaktifkan akun Anda sendiri")
		return
	}

	menus := req.AllowedMenus
	if isAdminRole(req.Role) {
		menus = allMenuIDs
	}
	if menus == nil {
		menus = []string{}
	}
	menusBytes, _ := json.Marshal(menus)

	var emailVal any
	if req.Email != "" {
		emailVal = req.Email
	}

	res, err := a.DB.Exec(
		a.q(`UPDATE users SET full_name = ?, email = ?, role = ?, status = ?, allowed_menus = ? WHERE id = ?`),
		req.FullName, emailVal, req.Role, req.Status, string(menusBytes), id,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Gagal memperbarui data pengguna (email mungkin duplikat)")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Pengguna tidak ditemukan")
		return
	}

	if strings.TrimSpace(req.NewPassword) != "" {
		if len(req.NewPassword) < 6 {
			writeError(w, http.StatusBadRequest, "Password baru minimal 6 karakter")
			return
		}
		if hash, err := auth.HashPassword(req.NewPassword); err == nil {
			_, _ = a.DB.Exec(a.q(`UPDATE users SET password_hash = ? WHERE id = ?`), hash, id)
		}
	}

	writeJSON(w, http.StatusOK, "Data pengguna & hak akses menu berhasil diperbarui!", nil)
}

func (a *App) VerifyUser(w http.ResponseWriter, r *http.Request) {
	if _, ok := a.requireAdministrator(w, r); !ok {
		return
	}

	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var req struct {
		Status       string   `json:"status"`
		Role         string   `json:"role"`
		AllowedMenus []string `json:"allowed_menus"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data verifikasi tidak valid")
		return
	}

	req.Status = strings.ToUpper(strings.TrimSpace(req.Status))
	if req.Status != "ACTIVE" && req.Status != "REJECTED" && req.Status != "PENDING" {
		writeError(w, http.StatusBadRequest, "Status verifikasi harus ACTIVE atau REJECTED")
		return
	}
	req.Role = normalizeRole(req.Role)

	menus := req.AllowedMenus
	if isAdminRole(req.Role) {
		menus = allMenuIDs
	}

	if menus != nil {
		menusBytes, _ := json.Marshal(menus)
		_, err = a.DB.Exec(
			a.q(`UPDATE users SET status = ?, role = ?, allowed_menus = ? WHERE id = ?`),
			req.Status, req.Role, string(menusBytes), id,
		)
	} else {
		_, err = a.DB.Exec(
			a.q(`UPDATE users SET status = ?, role = ? WHERE id = ?`),
			req.Status, req.Role, id,
		)
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memverifikasi pengguna")
		return
	}

	msg := "Akun pengguna berhasil diverifikasi dan diaktifkan!"
	if req.Status == "REJECTED" {
		msg = "Pendaftaran pengguna ditolak."
	}
	writeJSON(w, http.StatusOK, msg, nil)
}

func (a *App) DeleteUser(w http.ResponseWriter, r *http.Request) {
	claims, ok := a.requireAdministrator(w, r)
	if !ok {
		return
	}

	id, err := parsePathID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if id == claims.UserID {
		writeError(w, http.StatusBadRequest, "Anda tidak dapat menghapus akun Anda sendiri")
		return
	}

	res, err := a.DB.Exec(a.q(`DELETE FROM users WHERE id = ?`), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus pengguna")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Pengguna tidak ditemukan")
		return
	}

	writeJSON(w, http.StatusOK, "Pengguna berhasil dihapus", nil)
}
