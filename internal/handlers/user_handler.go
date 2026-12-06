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

	reqContent := strings.ToLower(r.Header.Get("Content-Type"))
	var username, password, fullName, email, role, status string
	var allowedMenus []string
	var avatarURL string

	if strings.HasPrefix(reqContent, "multipart/form-data") {
		if err := r.ParseMultipartForm(10 << 20); err != nil {
			writeError(w, http.StatusBadRequest, "Format form user tidak valid")
			return
		}
		username = strings.TrimSpace(r.FormValue("username"))
		password = r.FormValue("password")
		fullName = strings.TrimSpace(r.FormValue("full_name"))
		email = strings.TrimSpace(r.FormValue("email"))
		role = normalizeRole(r.FormValue("role"))
		status = strings.ToUpper(strings.TrimSpace(r.FormValue("status")))
		if rawMenus := strings.TrimSpace(r.FormValue("allowed_menus")); rawMenus != "" {
			_ = json.Unmarshal([]byte(rawMenus), &allowedMenus)
		}
		if file, header, err := r.FormFile("avatar"); err == nil {
			defer file.Close()
			saved, saveErr := a.saveUploadedImage(file, header, "avatars", "avatar", 2*1024*1024)
			if saveErr != nil {
				writeError(w, http.StatusBadRequest, saveErr.Error())
				return
			}
			avatarURL = saved
		}
	} else {
		var req struct {
			Username     string   `json:"username"`
			Password     string   `json:"password"`
			FullName     string   `json:"full_name"`
			Email        string   `json:"email"`
			Role         string   `json:"role"`
			Status       string   `json:"status"`
			AllowedMenus []string `json:"allowed_menus"`
			AvatarURL    string   `json:"avatar_url"`
		}
		if err := decodeJSON(r, &req); err != nil {
			writeError(w, http.StatusBadRequest, "Format data user tidak valid")
			return
		}
		username = strings.TrimSpace(req.Username)
		password = req.Password
		fullName = strings.TrimSpace(req.FullName)
		email = strings.TrimSpace(req.Email)
		role = normalizeRole(req.Role)
		status = strings.ToUpper(strings.TrimSpace(req.Status))
		allowedMenus = req.AllowedMenus
		avatarURL = strings.TrimSpace(req.AvatarURL)
	}

	if status == "" {
		status = "ACTIVE"
	}
	if username == "" || len(password) < 6 || fullName == "" {
		writeError(w, http.StatusBadRequest, "Nama lengkap, username, dan password (min. 6 karakter) wajib diisi")
		return
	}

	hash, err := auth.HashPassword(password)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memproses password")
		return
	}

	menus := allowedMenus
	if isAdminRole(role) {
		menus = allMenuIDs
	}
	if menus == nil {
		menus = []string{"dashboard"}
	}
	menusBytes, _ := json.Marshal(menus)

	var emailVal any
	if email != "" {
		emailVal = email
	}

	id, err := a.Store.InsertAndGetID(
		a.DB,
		`INSERT INTO users (username, email, password_hash, full_name, role, status, allowed_menus, auth_provider, avatar_url)
		 VALUES (?, ?, ?, ?, ?, ?, ?, 'local', ?)`,
		username, emailVal, hash, fullName, role, status, string(menusBytes), avatarURL,
	)
	if err != nil {
		writeError(w, http.StatusConflict, "Username atau email sudah digunakan")
		return
	}

	writeJSON(w, http.StatusCreated, "Pengguna '"+fullName+"' berhasil ditambahkan!", map[string]any{"id": id, "avatar_url": avatarURL})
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

	var existingAvatar sql.NullString
	if err := a.DB.QueryRow(a.q(`SELECT avatar_url FROM users WHERE id = ?`), id).Scan(&existingAvatar); err != nil {
		writeError(w, http.StatusNotFound, "Pengguna tidak ditemukan")
		return
	}

	reqContent := strings.ToLower(r.Header.Get("Content-Type"))
	var fullName, email, role, status, newPassword string
	var allowedMenus []string
	avatarURL := existingAvatar.String
	removeAvatar := false

	if strings.HasPrefix(reqContent, "multipart/form-data") {
		if err := r.ParseMultipartForm(10 << 20); err != nil {
			writeError(w, http.StatusBadRequest, "Format data tidak valid")
			return
		}
		fullName = strings.TrimSpace(r.FormValue("full_name"))
		email = strings.TrimSpace(r.FormValue("email"))
		role = normalizeRole(r.FormValue("role"))
		status = strings.ToUpper(strings.TrimSpace(r.FormValue("status")))
		newPassword = r.FormValue("new_password")
		removeAvatar = r.FormValue("remove_avatar") == "1" || r.FormValue("remove_avatar") == "true"
		if rawMenus := strings.TrimSpace(r.FormValue("allowed_menus")); rawMenus != "" {
			_ = json.Unmarshal([]byte(rawMenus), &allowedMenus)
		}
		if file, header, err := r.FormFile("avatar"); err == nil {
			defer file.Close()
			saved, saveErr := a.saveUploadedImage(file, header, "avatars", "avatar", 2*1024*1024)
			if saveErr != nil {
				writeError(w, http.StatusBadRequest, saveErr.Error())
				return
			}
			a.removeLocalUploadFile(existingAvatar.String, "avatars")
			avatarURL = saved
			removeAvatar = false
		}
	} else {
		var req struct {
			FullName     string   `json:"full_name"`
			Email        string   `json:"email"`
			Role         string   `json:"role"`
			Status       string   `json:"status"`
			AllowedMenus []string `json:"allowed_menus"`
			NewPassword  string   `json:"new_password"`
			RemoveAvatar bool     `json:"remove_avatar"`
			AvatarURL    *string  `json:"avatar_url"`
		}
		if err := decodeJSON(r, &req); err != nil {
			writeError(w, http.StatusBadRequest, "Format data tidak valid")
			return
		}
		fullName = strings.TrimSpace(req.FullName)
		email = strings.TrimSpace(req.Email)
		role = normalizeRole(req.Role)
		status = strings.ToUpper(strings.TrimSpace(req.Status))
		allowedMenus = req.AllowedMenus
		newPassword = req.NewPassword
		removeAvatar = req.RemoveAvatar
		if req.AvatarURL != nil {
			avatarURL = strings.TrimSpace(*req.AvatarURL)
		}
	}

	if removeAvatar {
		a.removeLocalUploadFile(existingAvatar.String, "avatars")
		avatarURL = ""
	}

	if fullName == "" {
		writeError(w, http.StatusBadRequest, "Nama lengkap wajib diisi")
		return
	}
	if id == claims.UserID && (!isAdminRole(role) || status != "ACTIVE") {
		writeError(w, http.StatusBadRequest, "Anda tidak dapat menurunkan role atau menonaktifkan akun Anda sendiri")
		return
	}

	menus := allowedMenus
	if isAdminRole(role) {
		menus = allMenuIDs
	}
	if menus == nil {
		menus = []string{}
	}
	menusBytes, _ := json.Marshal(menus)

	var emailVal any
	if email != "" {
		emailVal = email
	}

	res, err := a.DB.Exec(
		a.q(`UPDATE users SET full_name = ?, email = ?, role = ?, status = ?, allowed_menus = ?, avatar_url = ? WHERE id = ?`),
		fullName, emailVal, role, status, string(menusBytes), avatarURL, id,
	)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Gagal memperbarui data pengguna (email mungkin duplikat)")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Pengguna tidak ditemukan")
		return
	}

	if strings.TrimSpace(newPassword) != "" {
		if len(newPassword) < 6 {
			writeError(w, http.StatusBadRequest, "Password baru minimal 6 karakter")
			return
		}
		if hash, err := auth.HashPassword(newPassword); err == nil {
			_, _ = a.DB.Exec(a.q(`UPDATE users SET password_hash = ? WHERE id = ?`), hash, id)
		}
	}

	writeJSON(w, http.StatusOK, "Data pengguna & hak akses menu berhasil diperbarui!", map[string]any{"avatar_url": avatarURL})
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

	var existingAvatar sql.NullString
	_ = a.DB.QueryRow(a.q(`SELECT avatar_url FROM users WHERE id = ?`), id).Scan(&existingAvatar)

	res, err := a.DB.Exec(a.q(`DELETE FROM users WHERE id = ?`), id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menghapus pengguna")
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeError(w, http.StatusNotFound, "Pengguna tidak ditemukan")
		return
	}
	a.removeLocalUploadFile(existingAvatar.String, "avatars")

	writeJSON(w, http.StatusOK, "Pengguna berhasil dihapus", nil)
}

func (a *App) UploadMyAvatar(w http.ResponseWriter, r *http.Request) {
	claims, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "Belum login")
		return
	}
	if err := r.ParseMultipartForm(10 << 20); err != nil {
		writeError(w, http.StatusBadRequest, "Format upload foto tidak valid")
		return
	}

	var existingAvatar sql.NullString
	_ = a.DB.QueryRow(a.q(`SELECT avatar_url FROM users WHERE id = ?`), claims.UserID).Scan(&existingAvatar)

	if r.FormValue("remove_avatar") == "1" {
		a.removeLocalUploadFile(existingAvatar.String, "avatars")
		_, _ = a.DB.Exec(a.q(`UPDATE users SET avatar_url = '' WHERE id = ?`), claims.UserID)
		writeJSON(w, http.StatusOK, "Foto profil dihapus", map[string]any{"avatar_url": ""})
		return
	}

	file, header, err := r.FormFile("avatar")
	if err != nil {
		writeError(w, http.StatusBadRequest, "Pilih file foto profil terlebih dahulu")
		return
	}
	defer file.Close()

	saved, saveErr := a.saveUploadedImage(file, header, "avatars", "avatar", 2*1024*1024)
	if saveErr != nil {
		writeError(w, http.StatusBadRequest, saveErr.Error())
		return
	}
	a.removeLocalUploadFile(existingAvatar.String, "avatars")
	if _, err := a.DB.Exec(a.q(`UPDATE users SET avatar_url = ? WHERE id = ?`), saved, claims.UserID); err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal memperbarui foto profil")
		return
	}

	writeJSON(w, http.StatusOK, "Foto profil berhasil diperbarui!", map[string]any{"avatar_url": saved})
}
