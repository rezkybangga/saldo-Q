package handlers

import (
	"net/http"
	"strings"

	"saldo-q/internal/models"
)

func (a *App) GetSettings(w http.ResponseWriter, r *http.Request) {
	var s models.CompanySettings
	err := a.DB.QueryRow(`
		SELECT id, company_name, tagline, address, phone, email, website, npwp,
		       bank_name, bank_account, bank_holder, city, leader_name, leader_title, updated_at
		FROM company_settings WHERE id = 1
	`).Scan(
		&s.ID, &s.CompanyName, &s.Tagline, &s.Address, &s.Phone, &s.Email, &s.Website, &s.NPWP,
		&s.BankName, &s.BankAccount, &s.BankHolder, &s.City, &s.LeaderName, &s.LeaderTitle, &s.UpdatedAt,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal mengambil pengaturan perusahaan")
		return
	}
	writeJSON(w, http.StatusOK, "", s)
}

func (a *App) UpdateSettings(w http.ResponseWriter, r *http.Request) {
	var req models.CompanySettings
	if err := decodeJSON(r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "Format data pengaturan tidak valid")
		return
	}

	req.CompanyName = strings.TrimSpace(req.CompanyName)
	if req.CompanyName == "" {
		writeError(w, http.StatusBadRequest, "Nama perusahaan/usaha wajib diisi")
		return
	}

	_, err := a.DB.Exec(a.q(`
		UPDATE company_settings SET
			company_name = ?, tagline = ?, address = ?, phone = ?, email = ?, website = ?, npwp = ?,
			bank_name = ?, bank_account = ?, bank_holder = ?, city = ?, leader_name = ?, leader_title = ?,
			updated_at = CURRENT_TIMESTAMP
		WHERE id = 1`),
		req.CompanyName, req.Tagline, req.Address, req.Phone, req.Email, req.Website, req.NPWP,
		req.BankName, req.BankAccount, req.BankHolder, req.City, req.LeaderName, req.LeaderTitle,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Gagal menyimpan pengaturan perusahaan")
		return
	}

	writeJSON(w, http.StatusOK, "Pengaturan profil usaha & kop surat berhasil disimpan!", req)
}
