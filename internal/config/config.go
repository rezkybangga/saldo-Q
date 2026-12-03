package config

import (
	"bufio"
	"os"
	"strings"
)

type Config struct {
	Port               string
	AppURL             string
	FrontendURL        string
	DatabaseURL        string
	DBPath             string
	UploadDir          string
	SessionSecret      string
	GoogleClientID     string
	GoogleClientSecret string
	GoogleRedirectURL  string
	IsVercel           bool
}

func Load() Config {
	loadDotEnv(".env")
	loadDotEnv("../.env")

	isVercel := os.Getenv("VERCEL") == "1" || os.Getenv("VERCEL_ENV") != ""

	defaultFrontend := "http://localhost:5173"
	if isVercel {
		if vercelURL := strings.TrimSpace(os.Getenv("VERCEL_URL")); vercelURL != "" {
			defaultFrontend = "https://" + vercelURL
		} else {
			defaultFrontend = "/"
		}
	}

	defaultRedirect := "http://localhost:8080/api/auth/google/callback"
	if isVercel {
		defaultRedirect = ""
	}

	return Config{
		Port:               getEnv("PORT", "8080"),
		AppURL:             getEnv("APP_URL", "http://localhost:8080"),
		FrontendURL:        getEnv("FRONTEND_URL", defaultFrontend),
		DatabaseURL:        getEnv("DATABASE_URL", getEnv("POSTGRES_URL", "")),
		DBPath:             getEnv("DB_PATH", "./data/saldoq.db"),
		UploadDir:          getEnv("UPLOAD_DIR", "./uploads"),
		SessionSecret:      getEnv("SESSION_SECRET", "saldoq-dev-secret-change-in-production"),
		GoogleClientID:     cleanClientID(getEnv("GOOGLE_CLIENT_ID", "")),
		GoogleClientSecret: strings.Trim(getEnv("GOOGLE_CLIENT_SECRET", ""), `"' `),
		GoogleRedirectURL:  getEnv("GOOGLE_REDIRECT_URL", defaultRedirect),
		IsVercel:           isVercel,
	}
}

func (c Config) GoogleOAuthEnabled() bool {
	return c.GoogleClientID != "" && c.GoogleClientSecret != ""
}

func cleanClientID(v string) string {
	v = strings.Trim(strings.TrimSpace(v), `"'`)
	v = strings.TrimPrefix(v, "https://")
	v = strings.TrimPrefix(v, "http://")
	v = strings.TrimSuffix(v, "/")
	return v
}

func getEnv(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func loadDotEnv(path string) {
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()

	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		parts := strings.SplitN(line, "=", 2)
		if len(parts) != 2 {
			continue
		}
		k := strings.TrimSpace(parts[0])
		v := strings.TrimSpace(parts[1])
		v = strings.Trim(v, `"'`)
		if os.Getenv(k) == "" {
			_ = os.Setenv(k, v)
		}
	}
}
