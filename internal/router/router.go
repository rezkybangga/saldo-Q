package router

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"saldo-q/internal/auth"
	"saldo-q/internal/config"
	"saldo-q/internal/db"
	"saldo-q/internal/handlers"
)

func NewAppHandler() (http.Handler, *db.Store, error) {
	cfg := config.Load()

	if !cfg.IsVercel {
		_ = os.MkdirAll(filepath.Join(cfg.UploadDir, "gallery"), 0o755)
		_ = os.MkdirAll(filepath.Join(cfg.UploadDir, "assets"), 0o755)
		_ = os.MkdirAll(filepath.Join(cfg.UploadDir, "avatars"), 0o755)
		_ = os.MkdirAll(filepath.Join(cfg.UploadDir, "weighbridge"), 0o755)
		_ = os.MkdirAll(filepath.Join(cfg.UploadDir, "receipts"), 0o755)
	}

	store, err := db.Open(cfg.DatabaseURL, cfg.DBPath)
	if err != nil {
		return nil, nil, err
	}

	app := handlers.NewApp(store, cfg)
	mux := http.NewServeMux()

	// Public Auth & Health routes
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"success":true,"status":"ok"}`))
	})
	mux.HandleFunc("GET /api/auth/providers", app.AuthProviders)
	mux.HandleFunc("POST /api/auth/login", app.Login)
	mux.HandleFunc("POST /api/auth/register", app.Register)
	mux.HandleFunc("POST /api/auth/logout", app.Logout)
	mux.HandleFunc("GET /api/auth/google/login", app.GoogleLogin)
	mux.HandleFunc("GET /api/auth/google/callback", app.GoogleCallback)

	// Protected API routes
	api := http.NewServeMux()
	api.HandleFunc("GET /api/auth/me", app.Me)
	api.HandleFunc("POST /api/auth/change-password", app.ChangePassword)
	api.HandleFunc("POST /api/auth/avatar", app.UploadMyAvatar)
	api.HandleFunc("GET /api/system/metrics", app.GetSystemMetrics)

	// Accounting
	api.HandleFunc("GET /api/accounting/summary", app.AccountingSummary)
	api.HandleFunc("GET /api/accounting/tax-report", app.GetMonthlyTaxReport)
	api.HandleFunc("GET /api/accounts", app.ListAccounts)
	api.HandleFunc("POST /api/accounts", app.CreateAccount)
	api.HandleFunc("DELETE /api/accounts/{id}", app.DeleteAccount)
	api.HandleFunc("GET /api/transactions", app.ListTransactions)
	api.HandleFunc("POST /api/transactions", app.CreateTransaction)
	api.HandleFunc("POST /api/transactions/import", app.ImportTransactions)
	api.HandleFunc("PUT /api/transactions/{id}", app.UpdateTransaction)
	api.HandleFunc("DELETE /api/transactions/{id}", app.DeleteTransaction)

	// Contacts & Dynamic Categories
	api.HandleFunc("GET /api/contact-categories", app.ListContactCategories)
	api.HandleFunc("POST /api/contact-categories", app.CreateContactCategory)
	api.HandleFunc("PUT /api/contact-categories/{id}", app.UpdateContactCategory)
	api.HandleFunc("DELETE /api/contact-categories/{id}", app.DeleteContactCategory)
	api.HandleFunc("GET /api/contacts", app.ListContacts)
	api.HandleFunc("POST /api/contacts", app.CreateContact)
	api.HandleFunc("PUT /api/contacts/{id}", app.UpdateContact)
	api.HandleFunc("DELETE /api/contacts/{id}", app.DeleteContact)

	// Documents: NOTA, INVOICE, KWITANSI
	api.HandleFunc("GET /api/documents", app.ListDocuments)
	api.HandleFunc("GET /api/documents/{id}", app.GetDocument)
	api.HandleFunc("POST /api/documents", app.CreateDocument)
	api.HandleFunc("PUT /api/documents/{id}", app.UpdateDocument)
	api.HandleFunc("POST /api/documents/{id}/mark-paid", app.MarkDocumentPaid)
	api.HandleFunc("DELETE /api/documents/{id}", app.DeleteDocument)

	// Gallery Bukti Pengerjaan
	api.HandleFunc("GET /api/gallery", app.ListGallery)
	api.HandleFunc("POST /api/gallery", app.UploadGallery)
	api.HandleFunc("PUT /api/gallery/{id}", app.UpdateGallery)
	api.HandleFunc("DELETE /api/gallery/{id}", app.DeleteGallery)

	// e-Surat
	api.HandleFunc("GET /api/letters", app.ListLetters)
	api.HandleFunc("POST /api/letters", app.CreateLetter)
	api.HandleFunc("PUT /api/letters/{id}", app.UpdateLetter)
	api.HandleFunc("DELETE /api/letters/{id}", app.DeleteLetter)

	// Company Settings
	api.HandleFunc("GET /api/settings", app.GetSettings)
	api.HandleFunc("PUT /api/settings", app.UpdateSettings)

	// User Management (Administrator only)
	api.HandleFunc("GET /api/users", app.ListUsers)
	api.HandleFunc("POST /api/users", app.CreateUser)
	api.HandleFunc("PUT /api/users/{id}", app.UpdateUser)
	api.HandleFunc("POST /api/users/{id}/verify", app.VerifyUser)
	api.HandleFunc("DELETE /api/users/{id}", app.DeleteUser)

	// Struktural (Direktur, Manajemen, Admin, Operator & Driver)
	api.HandleFunc("GET /api/structural/categories", app.ListStructuralCategories)
	api.HandleFunc("POST /api/structural/categories", app.CreateStructuralCategory)
	api.HandleFunc("DELETE /api/structural/categories/{id}", app.DeleteStructuralCategory)
	api.HandleFunc("GET /api/structural", app.ListStructuralMembers)
	api.HandleFunc("POST /api/structural", app.CreateStructuralMember)
	api.HandleFunc("PUT /api/structural/{id}", app.UpdateStructuralMember)
	api.HandleFunc("DELETE /api/structural/{id}", app.DeleteStructuralMember)

	// Aset Perusahaan
	api.HandleFunc("GET /api/assets", app.ListAssets)
	api.HandleFunc("GET /api/assets/{id}", app.GetAsset)
	api.HandleFunc("POST /api/assets", app.CreateAsset)
	api.HandleFunc("PUT /api/assets/{id}", app.UpdateAsset)
	api.HandleFunc("POST /api/assets/{id}/attachments", app.AddAssetAttachment)
	api.HandleFunc("DELETE /api/assets/attachments/{id}", app.DeleteAssetAttachment)
	api.HandleFunc("DELETE /api/assets/{id}", app.DeleteAsset)

	// Stok Barang & Timbangan
	api.HandleFunc("GET /api/stock/units", app.ListStockUnits)
	api.HandleFunc("POST /api/stock/units", app.CreateStockUnit)
	api.HandleFunc("DELETE /api/stock/units/{id}", app.DeleteStockUnit)
	api.HandleFunc("GET /api/stock/items", app.ListStockItems)
	api.HandleFunc("POST /api/stock/items", app.CreateStockItem)
	api.HandleFunc("PUT /api/stock/items/{id}", app.UpdateStockItem)
	api.HandleFunc("DELETE /api/stock/items/{id}", app.DeleteStockItem)
	api.HandleFunc("GET /api/stock/movements", app.ListStockMovements)
	api.HandleFunc("POST /api/stock/movements", app.CreateStockMovement)
	api.HandleFunc("DELETE /api/stock/movements/{id}", app.DeleteStockMovement)

	// Monitoring Armada Truk & Driver
	api.HandleFunc("GET /api/fleet", app.GetFleetOverview)
	api.HandleFunc("POST /api/fleet/dispatch", app.CreateDispatch)
	api.HandleFunc("POST /api/fleet/dispatch/{id}/complete", app.CompleteDispatch)
	api.HandleFunc("DELETE /api/fleet/dispatch/{id}", app.DeleteDispatch)
	api.HandleFunc("POST /api/fleet/vehicles/{id}/status", app.UpdateVehicleFleetStatus)
	api.HandleFunc("POST /api/fleet/drivers/{id}/status", app.UpdateDriverDutyStatus)

	// Catatan Data Pengiriman Material
	api.HandleFunc("GET /api/deliveries", app.ListDeliveries)
	api.HandleFunc("POST /api/deliveries", app.CreateDelivery)
	api.HandleFunc("POST /api/deliveries/import", app.ImportDeliveries)
	api.HandleFunc("PUT /api/deliveries/{id}", app.UpdateDelivery)
	api.HandleFunc("DELETE /api/deliveries/{id}", app.DeleteDelivery)

	mux.Handle("/api/", auth.RequireAuth(cfg.SessionSecret, api))

	if !cfg.IsVercel {
		uploadFS := http.StripPrefix("/uploads/", http.FileServer(http.Dir(cfg.UploadDir)))
		mux.Handle("/uploads/", uploadFS)

		distDir := findDistDir()
		if distDir != "" {
			fs := http.FileServer(http.Dir(distDir))
			mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
				if strings.HasPrefix(r.URL.Path, "/api/") || strings.HasPrefix(r.URL.Path, "/uploads/") {
					http.NotFound(w, r)
					return
				}
				fullPath := filepath.Join(distDir, filepath.Clean(r.URL.Path))
				if info, err := os.Stat(fullPath); err == nil && !info.IsDir() {
					fs.ServeHTTP(w, r)
					return
				}
				http.ServeFile(w, r, filepath.Join(distDir, "index.html"))
			})
		}
	}

	return withCORS(cfg.FrontendURL, mux), store, nil
}

func findDistDir() string {
	candidates := []string{"./frontend/dist", "../frontend/dist", "./dist"}
	for _, p := range candidates {
		if info, err := os.Stat(filepath.Join(p, "index.html")); err == nil && !info.IsDir() {
			return p
		}
	}
	return ""
}

func withCORS(frontendURL string, next http.Handler) http.Handler {
	allowedOrigin := strings.TrimRight(frontendURL, "/")
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" && (origin == allowedOrigin || strings.HasPrefix(origin, "http://localhost:") || strings.HasPrefix(origin, "http://127.0.0.1:")) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
