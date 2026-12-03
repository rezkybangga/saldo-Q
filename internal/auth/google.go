package auth

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type GoogleUserInfo struct {
	Sub           string `json:"sub"`
	Email         string `json:"email"`
	EmailVerified bool   `json:"email_verified"`
	Name          string `json:"name"`
	Picture       string `json:"picture"`
}

func BuildGoogleAuthURL(clientID, redirectURL, state string) string {
	params := url.Values{}
	params.Set("client_id", clientID)
	params.Set("redirect_uri", redirectURL)
	params.Set("response_type", "code")
	params.Set("scope", "openid email profile")
	params.Set("state", state)
	params.Set("prompt", "select_account")
	return "https://accounts.google.com/o/oauth2/v2/auth?" + params.Encode()
}

func ExchangeGoogleCode(clientID, clientSecret, redirectURL, code string) (*GoogleUserInfo, error) {
	client := &http.Client{Timeout: 15 * time.Second}

	form := url.Values{}
	form.Set("code", code)
	form.Set("client_id", clientID)
	form.Set("client_secret", clientSecret)
	form.Set("redirect_uri", redirectURL)
	form.Set("grant_type", "authorization_code")

	resp, err := client.Post(
		"https://oauth2.googleapis.com/token",
		"application/x-www-form-urlencoded",
		strings.NewReader(form.Encode()),
	)
	if err != nil {
		return nil, fmt.Errorf("request google token: %w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("google token error (%d): %s", resp.StatusCode, string(body))
	}

	var tokenResp struct {
		AccessToken string `json:"access_token"`
	}
	if err := json.Unmarshal(body, &tokenResp); err != nil {
		return nil, fmt.Errorf("parse google token: %w", err)
	}
	if tokenResp.AccessToken == "" {
		return nil, fmt.Errorf("empty google access token")
	}

	req, err := http.NewRequest(http.MethodGet, "https://www.googleapis.com/oauth2/v3/userinfo", nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+tokenResp.AccessToken)

	uResp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("request google userinfo: %w", err)
	}
	defer uResp.Body.Close()

	uBody, _ := io.ReadAll(uResp.Body)
	if uResp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("google userinfo error (%d): %s", uResp.StatusCode, string(uBody))
	}

	var info GoogleUserInfo
	if err := json.Unmarshal(uBody, &info); err != nil {
		return nil, fmt.Errorf("parse google userinfo: %w", err)
	}
	if info.Email == "" {
		return nil, fmt.Errorf("email google tidak tersedia")
	}
	return &info, nil
}
