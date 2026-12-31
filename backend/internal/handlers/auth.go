package handlers

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/labstack/echo/v4"
	"golang.org/x/crypto/bcrypt"
)

type jwtClaims struct {
	Sub          string `json:"sub"`
	Email        string `json:"email"`
	Name         string `json:"name"`
	BusinessName string `json:"business_name"`
	Exp          int64  `json:"exp"`
	Iat          int64  `json:"iat"`
}

type authUserDTO struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Email        string `json:"email"`
	BusinessName string `json:"business_name"`
	AvatarURL    string `json:"avatar_url,omitempty"`
}

func (h *Handler) signJWT(u authUserDTO) (string, error) {
	headerJSON := `{"alg":"HS256","typ":"JWT"}`
	now := time.Now().Unix()
	claims := jwtClaims{
		Sub:          u.ID,
		Email:        u.Email,
		Name:         u.Name,
		BusinessName: u.BusinessName,
		Iat:          now,
		Exp:          now + int64((7 * 24 * time.Hour).Seconds()),
	}
	payloadBytes, err := json.Marshal(claims)
	if err != nil {
		return "", err
	}

	hEnc := base64.RawURLEncoding.EncodeToString([]byte(headerJSON))
	pEnc := base64.RawURLEncoding.EncodeToString(payloadBytes)
	signingInput := hEnc + "." + pEnc

	mac := hmac.New(sha256.New, []byte(h.Cfg.JWTSecret))
	mac.Write([]byte(signingInput))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return signingInput + "." + sig, nil
}

func (h *Handler) verifyJWT(token string) (*jwtClaims, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return nil, errors.New("malformed token")
	}
	signingInput := parts[0] + "." + parts[1]
	mac := hmac.New(sha256.New, []byte(h.Cfg.JWTSecret))
	mac.Write([]byte(signingInput))
	expectedSig := mac.Sum(nil)

	gotSig, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil || !hmac.Equal(expectedSig, gotSig) {
		return nil, errors.New("invalid signature")
	}

	payloadBytes, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil, errors.New("invalid payload encoding")
	}
	var claims jwtClaims
	if err := json.Unmarshal(payloadBytes, &claims); err != nil {
		return nil, errors.New("invalid payload json")
	}
	if claims.Sub == "" || time.Now().Unix() > claims.Exp {
		return nil, errors.New("token expired")
	}
	return &claims, nil
}

// extractBearerToken reads JWT from Authorization header or ?token= query param (for SSE EventSource).
func extractBearerToken(c echo.Context) string {
	authHeader := strings.TrimSpace(c.Request().Header.Get(echo.HeaderAuthorization))
	if strings.HasPrefix(strings.ToLower(authHeader), "bearer ") {
		return strings.TrimSpace(authHeader[7:])
	}
	if qTok := strings.TrimSpace(c.QueryParam("token")); qTok != "" {
		return qTok
	}
	return ""
}

// RequireAuth enforces a valid KawalDeal JWT on protected API endpoints (supports Bearer header or ?token= for SSE).
func (h *Handler) RequireAuth(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c echo.Context) error {
		tok := extractBearerToken(c)
		if tok == "" {
			return c.JSON(http.StatusUnauthorized, map[string]string{"error": "autentikasi diperlukan, silakan masuk terlebih dahulu"})
		}
		claims, err := h.verifyJWT(tok)
		if err != nil || claims.Sub == "" {
			return c.JSON(http.StatusUnauthorized, map[string]string{"error": "sesi login tidak valid atau telah berakhir"})
		}
		c.Set("user_id", claims.Sub)
		return next(c)
	}
}

// currentUserID resolves the authenticated user's UUID from middleware context or JWT.
func (h *Handler) currentUserID(c echo.Context) string {
	if uid, ok := c.Get("user_id").(string); ok && uid != "" {
		return uid
	}
	tok := extractBearerToken(c)
	if tok != "" {
		if claims, err := h.verifyJWT(tok); err == nil && claims.Sub != "" {
			return claims.Sub
		}
	}
	return DemoUserID
}

// DemoLogin returns a valid JWT + user profile for the built-in Demo account.
func (h *Handler) DemoLogin(c echo.Context) error {
	u := authUserDTO{
		ID:           DemoUserID,
		Name:         "Raka Pratama (Demo)",
		Email:        "demo@kawaldeal.id",
		BusinessName: "KawalDeal Studio",
	}
	if h.DB != nil {
		var dbName, dbEmail, dbBiz string
		if err := h.DB.QueryRow(c.Request().Context(),
			`SELECT name, email, business_name FROM users WHERE id = $1`, DemoUserID,
		).Scan(&dbName, &dbEmail, &dbBiz); err == nil {
			u.Name = dbName
			u.Email = dbEmail
			u.BusinessName = dbBiz
		}
	}
	token, _ := h.signJWT(u)
	return c.JSON(http.StatusOK, map[string]any{
		"token":     token,
		"user":      u,
		"demo_mode": true,
	})
}

type registerRequest struct {
	Name         string `json:"name"`
	BusinessName string `json:"business_name"`
	Email        string `json:"email"`
	Password     string `json:"password"`
}

func (h *Handler) Register(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "database not configured"})
	}

	var req registerRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "invalid request body"})
	}

	req.Name = strings.TrimSpace(req.Name)
	req.BusinessName = strings.TrimSpace(req.BusinessName)
	req.Email = strings.ToLower(strings.TrimSpace(req.Email))

	if req.Name == "" || req.Email == "" || !strings.Contains(req.Email, "@") {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "nama dan email valid wajib diisi"})
	}
	if len(req.Password) < 6 {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "password minimal 6 karakter"})
	}
	if req.BusinessName == "" {
		req.BusinessName = req.Name + " Studio"
	}

	ctx := c.Request().Context()
	var exists bool
	if err := h.DB.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM users WHERE LOWER(email) = $1)`, req.Email).Scan(&exists); err == nil && exists {
		return c.JSON(http.StatusConflict, map[string]string{"error": "email sudah terdaftar, silakan masuk"})
	}

	hashBytes, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "gagal memproses password"})
	}

	userID := uuid.NewString()
	_, err = h.DB.Exec(ctx,
		`INSERT INTO users (id, name, email, business_name, password_hash)
		 VALUES ($1, $2, $3, $4, $5)`,
		userID, req.Name, req.Email, req.BusinessName, string(hashBytes),
	)
	if err != nil {
		log.Printf("[ERROR] Register insert user failed: %v", err)
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "gagal membuat akun, silakan coba lagi"})
	}
	h.seedStarterRateCards(ctx, userID)

	u := authUserDTO{
		ID:           userID,
		Name:         req.Name,
		Email:        req.Email,
		BusinessName: req.BusinessName,
	}
	token, err := h.signJWT(u)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "gagal membuat sesi token"})
	}

	return c.JSON(http.StatusCreated, map[string]any{
		"token":     token,
		"user":      u,
		"demo_mode": false,
	})
}

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (h *Handler) Login(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "database not configured"})
	}

	var req loginRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "invalid request body"})
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))
	if email == "" || req.Password == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "email dan password wajib diisi"})
	}

	// Convenience: allow built-in demo credentials seamlessly
	if email == "demo@kawaldeal.id" && req.Password == "kawaldeal-demo" {
		return h.DemoLogin(c)
	}

	ctx := c.Request().Context()
	var u authUserDTO
	var passwordHash string
	err := h.DB.QueryRow(ctx,
		`SELECT id, name, email, business_name, COALESCE(password_hash, '')
		 FROM users WHERE LOWER(email) = $1 LIMIT 1`,
		email,
	).Scan(&u.ID, &u.Name, &u.Email, &u.BusinessName, &passwordHash)
	if err != nil || passwordHash == "" {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "email atau password salah"})
	}

	if err := bcrypt.CompareHashAndPassword([]byte(passwordHash), []byte(req.Password)); err != nil {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "email atau password salah"})
	}

	token, err := h.signJWT(u)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "gagal membuat sesi token"})
	}

	return c.JSON(http.StatusOK, map[string]any{
		"token":     token,
		"user":      u,
		"demo_mode": u.ID == DemoUserID,
	})
}

func (h *Handler) AuthMe(c echo.Context) error {
	tok := extractBearerToken(c)
	if tok == "" {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "token tidak ditemukan"})
	}
	claims, err := h.verifyJWT(tok)
	if err != nil {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "sesi tidak valid atau kedaluwarsa"})
	}

	u := authUserDTO{
		ID:           claims.Sub,
		Name:         claims.Name,
		Email:        claims.Email,
		BusinessName: claims.BusinessName,
	}
	if h.DB != nil {
		_ = h.DB.QueryRow(c.Request().Context(),
			`SELECT name, email, business_name FROM users WHERE id = $1`, claims.Sub,
		).Scan(&u.Name, &u.Email, &u.BusinessName)
	}

	return c.JSON(http.StatusOK, map[string]any{
		"user":      u,
		"demo_mode": u.ID == DemoUserID,
	})
}

type updateProfileRequest struct {
	Name         string `json:"name"`
	BusinessName string `json:"business_name"`
}

// UpdateProfile updates the authenticated user's full name and business/studio name in PostgreSQL
// so PDF documents and AI Agent email/WA signatures stay in sync.
func (h *Handler) UpdateProfile(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "database not configured"})
	}

	var req updateProfileRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "invalid request body"})
	}

	req.Name = strings.TrimSpace(req.Name)
	req.BusinessName = strings.TrimSpace(req.BusinessName)
	if req.Name == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "nama lengkap wajib diisi"})
	}
	if req.BusinessName == "" {
		req.BusinessName = req.Name + " Studio"
	}

	userID := h.currentUserID(c)
	ctx := c.Request().Context()
	var u authUserDTO
	err := h.DB.QueryRow(ctx,
		`UPDATE users
		 SET name = $1, business_name = $2
		 WHERE id = $3
		 RETURNING id, name, email, business_name, COALESCE(avatar_url, '')`,
		req.Name, req.BusinessName, userID,
	).Scan(&u.ID, &u.Name, &u.Email, &u.BusinessName, &u.AvatarURL)
	if err != nil {
		return c.JSON(http.StatusNotFound, map[string]string{"error": "akun tidak ditemukan"})
	}

	token, _ := h.signJWT(u)
	return c.JSON(http.StatusOK, map[string]any{
		"token":     token,
		"user":      u,
		"demo_mode": u.ID == DemoUserID,
	})
}

// AuthProviders exposes public OAuth Client IDs so the frontend knows which providers are enabled.
func (h *Handler) AuthProviders(c echo.Context) error {
	googleID := strings.TrimSpace(h.Cfg.GoogleClientID)
	githubID := strings.TrimSpace(h.Cfg.GitHubClientID)
	githubSecret := strings.TrimSpace(h.Cfg.GitHubClientSecret)
	return c.JSON(http.StatusOK, map[string]any{
		"google_enabled":   googleID != "",
		"google_client_id": googleID,
		"github_enabled":   githubID != "" && githubSecret != "",
		"github_client_id": githubID,
	})
}

type googleAuthRequest struct {
	Credential  string `json:"credential"`   // Google Identity Services ID token
	AccessToken string `json:"access_token"` // Google OAuth2 access token (for custom button)
}

// GoogleAuth verifies a Google ID token or OAuth2 access token, upserts the user, and returns a KawalDeal JWT.
func (h *Handler) GoogleAuth(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "database not configured"})
	}
	if strings.TrimSpace(h.Cfg.GoogleClientID) == "" {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "Google OAuth belum dikonfigurasi di server (GOOGLE_CLIENT_ID kosong)"})
	}

	var req googleAuthRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "invalid request body"})
	}
	req.Credential = strings.TrimSpace(req.Credential)
	req.AccessToken = strings.TrimSpace(req.AccessToken)
	if req.Credential == "" && req.AccessToken == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "credential atau access_token Google wajib dikirim"})
	}

	httpClient := &http.Client{Timeout: 10 * time.Second}
	var email, fullName, avatarURL string

	if req.Credential != "" {
		endpoint := "https://oauth2.googleapis.com/tokeninfo?id_token=" + url.QueryEscape(req.Credential)
		resp, err := httpClient.Get(endpoint)
		if err != nil {
			return c.JSON(http.StatusBadGateway, map[string]string{"error": "gagal menghubungi Google untuk verifikasi token"})
		}
		defer resp.Body.Close()
		body, _ := io.ReadAll(resp.Body)
		if resp.StatusCode != http.StatusOK {
			return c.JSON(http.StatusUnauthorized, map[string]string{"error": "token Google tidak valid atau kedaluwarsa"})
		}
		var info struct {
			Aud           string `json:"aud"`
			Email         string `json:"email"`
			EmailVerified string `json:"email_verified"`
			Name          string `json:"name"`
			Picture       string `json:"picture"`
		}
		if err := json.Unmarshal(body, &info); err != nil {
			return c.JSON(http.StatusUnauthorized, map[string]string{"error": "gagal membaca respons Google"})
		}
		if info.Aud != strings.TrimSpace(h.Cfg.GoogleClientID) {
			return c.JSON(http.StatusUnauthorized, map[string]string{"error": "Google Client ID tidak cocok"})
		}
		if info.Email == "" || (info.EmailVerified != "true" && info.EmailVerified != "1") {
			return c.JSON(http.StatusUnauthorized, map[string]string{"error": "email Google belum terverifikasi"})
		}
		email = info.Email
		fullName = info.Name
		avatarURL = info.Picture
	} else {
		httpReq, _ := http.NewRequestWithContext(c.Request().Context(), http.MethodGet, "https://www.googleapis.com/oauth2/v3/userinfo", nil)
		httpReq.Header.Set("Authorization", "Bearer "+req.AccessToken)
		resp, err := httpClient.Do(httpReq)
		if err != nil {
			return c.JSON(http.StatusBadGateway, map[string]string{"error": "gagal menghubungi Google userinfo"})
		}
		defer resp.Body.Close()
		body, _ := io.ReadAll(resp.Body)
		if resp.StatusCode != http.StatusOK {
			return c.JSON(http.StatusUnauthorized, map[string]string{"error": "access token Google tidak valid"})
		}
		var info struct {
			Email         string `json:"email"`
			EmailVerified bool   `json:"email_verified"`
			Name          string `json:"name"`
			Picture       string `json:"picture"`
		}
		if err := json.Unmarshal(body, &info); err != nil || info.Email == "" || !info.EmailVerified {
			return c.JSON(http.StatusUnauthorized, map[string]string{"error": "profil Google tidak valid atau email belum terverifikasi"})
		}
		email = info.Email
		fullName = info.Name
		avatarURL = info.Picture
	}

	return h.completeOAuthLogin(c, "google", email, fullName, avatarURL)
}

type githubAuthRequest struct {
	Code        string `json:"code"`
	RedirectURI string `json:"redirect_uri"`
}

// GitHubAuth exchanges a GitHub OAuth authorization code, fetches user profile & verified email, and returns a KawalDeal JWT.
func (h *Handler) GitHubAuth(c echo.Context) error {
	if h.DB == nil {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "database not configured"})
	}
	clientID := strings.TrimSpace(h.Cfg.GitHubClientID)
	clientSecret := strings.TrimSpace(h.Cfg.GitHubClientSecret)
	if clientID == "" || clientSecret == "" {
		return c.JSON(http.StatusServiceUnavailable, map[string]string{"error": "GitHub OAuth belum dikonfigurasi di server (GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET kosong)"})
	}

	var req githubAuthRequest
	if err := c.Bind(&req); err != nil {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "invalid request body"})
	}
	req.Code = strings.TrimSpace(req.Code)
	if req.Code == "" {
		return c.JSON(http.StatusBadRequest, map[string]string{"error": "code OAuth GitHub wajib dikirim"})
	}

	ctx := c.Request().Context()
	httpClient := &http.Client{Timeout: 12 * time.Second}

	// 1. Exchange code for GitHub access_token
	tokenPayload := map[string]string{
		"client_id":     clientID,
		"client_secret": clientSecret,
		"code":          req.Code,
	}
	if strings.TrimSpace(req.RedirectURI) != "" {
		tokenPayload["redirect_uri"] = strings.TrimSpace(req.RedirectURI)
	}
	payloadBytes, _ := json.Marshal(tokenPayload)
	tReq, _ := http.NewRequestWithContext(ctx, http.MethodPost, "https://github.com/login/oauth/access_token", bytes.NewReader(payloadBytes))
	tReq.Header.Set("Content-Type", "application/json")
	tReq.Header.Set("Accept", "application/json")

	tResp, err := httpClient.Do(tReq)
	if err != nil {
		return c.JSON(http.StatusBadGateway, map[string]string{"error": "gagal menukar kode OAuth dengan GitHub"})
	}
	defer tResp.Body.Close()
	tBody, _ := io.ReadAll(tResp.Body)

	var tokRes struct {
		AccessToken string `json:"access_token"`
		Error       string `json:"error"`
		ErrorDesc   string `json:"error_description"`
	}
	if err := json.Unmarshal(tBody, &tokRes); err != nil || tokRes.AccessToken == "" {
		msg := "kode OAuth GitHub tidak valid atau sudah kedaluwarsa"
		if tokRes.ErrorDesc != "" {
			msg = tokRes.ErrorDesc
		}
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": msg})
	}

	// 2. Fetch GitHub user profile
	uReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.github.com/user", nil)
	uReq.Header.Set("Authorization", "Bearer "+tokRes.AccessToken)
	uReq.Header.Set("Accept", "application/vnd.github+json")
	uReq.Header.Set("User-Agent", "KawalDeal-App")

	uResp, err := httpClient.Do(uReq)
	if err != nil {
		return c.JSON(http.StatusBadGateway, map[string]string{"error": "gagal mengambil profil GitHub"})
	}
	defer uResp.Body.Close()
	uBody, _ := io.ReadAll(uResp.Body)
	if uResp.StatusCode != http.StatusOK {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "gagal memverifikasi akun GitHub"})
	}

	var ghUser struct {
		ID        int64  `json:"id"`
		Login     string `json:"login"`
		Name      string `json:"name"`
		Email     string `json:"email"`
		AvatarURL string `json:"avatar_url"`
	}
	if err := json.Unmarshal(uBody, &ghUser); err != nil {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "gagal membaca profil GitHub"})
	}

	email := strings.TrimSpace(ghUser.Email)
	// 3. If email is private on GitHub profile, query /user/emails
	if email == "" {
		eReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.github.com/user/emails", nil)
		eReq.Header.Set("Authorization", "Bearer "+tokRes.AccessToken)
		eReq.Header.Set("Accept", "application/vnd.github+json")
		eReq.Header.Set("User-Agent", "KawalDeal-App")
		if eResp, eErr := httpClient.Do(eReq); eErr == nil {
			defer eResp.Body.Close()
			if eResp.StatusCode == http.StatusOK {
				eBody, _ := io.ReadAll(eResp.Body)
				var emails []struct {
					Email    string `json:"email"`
					Primary  bool   `json:"primary"`
					Verified bool   `json:"verified"`
				}
				if json.Unmarshal(eBody, &emails) == nil {
					for _, em := range emails {
						if em.Primary && em.Verified && em.Email != "" {
							email = em.Email
							break
						}
					}
					if email == "" {
						for _, em := range emails {
							if em.Verified && em.Email != "" {
								email = em.Email
								break
							}
						}
					}
				}
			}
		}
	}
	if email == "" && ghUser.Login != "" {
		email = fmt.Sprintf("%s@users.noreply.github.com", strings.ToLower(ghUser.Login))
	}
	if email == "" {
		return c.JSON(http.StatusUnauthorized, map[string]string{"error": "tidak dapat menemukan email akun GitHub"})
	}

	fullName := strings.TrimSpace(ghUser.Name)
	if fullName == "" {
		fullName = ghUser.Login
	}
	return h.completeOAuthLogin(c, "github", email, fullName, ghUser.AvatarURL)
}

func (h *Handler) completeOAuthLogin(c echo.Context, provider, rawEmail, rawName, avatarURL string) error {
	ctx := c.Request().Context()
	email := strings.ToLower(strings.TrimSpace(rawEmail))
	name := strings.TrimSpace(rawName)
	if name == "" {
		name = strings.Split(email, "@")[0]
	}

	var u authUserDTO
	isNewAccount := false

	err := h.DB.QueryRow(ctx,
		`SELECT id, name, email, business_name, COALESCE(avatar_url, '')
		 FROM users WHERE LOWER(email) = $1 LIMIT 1`,
		email,
	).Scan(&u.ID, &u.Name, &u.Email, &u.BusinessName, &u.AvatarURL)

	if err != nil || u.ID == "" {
		isNewAccount = true
		u = authUserDTO{
			ID:           uuid.NewString(),
			Name:         name,
			Email:        email,
			BusinessName: name + " Studio",
			AvatarURL:    avatarURL,
		}
		_, insErr := h.DB.Exec(ctx,
			`INSERT INTO users (id, name, email, business_name, password_hash, auth_provider, avatar_url)
			 VALUES ($1, $2, $3, $4, '', $5, $6)`,
			u.ID, u.Name, u.Email, u.BusinessName, provider, u.AvatarURL,
		)
		if insErr != nil {
			log.Printf("[ERROR] OAuth insert user failed (%s): %v", provider, insErr)
			return c.JSON(http.StatusInternalServerError, map[string]string{"error": "gagal menyimpan akun OAuth, silakan coba lagi"})
		}
		h.seedStarterRateCards(ctx, u.ID)
	} else if avatarURL != "" && u.AvatarURL == "" {
		u.AvatarURL = avatarURL
		_, _ = h.DB.Exec(ctx, `UPDATE users SET avatar_url = $1 WHERE id = $2`, avatarURL, u.ID)
	}

	token, err := h.signJWT(u)
	if err != nil {
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "gagal membuat sesi token"})
	}

	return c.JSON(http.StatusOK, map[string]any{
		"token":          token,
		"user":           u,
		"demo_mode":      u.ID == DemoUserID,
		"is_new_account": isNewAccount,
		"provider":       provider,
	})
}

// seedStarterRateCards inserts 4 editable default rate cards for a newly registered user
// so the AI Agent's quotation preset works immediately out of the box.
func (h *Handler) seedStarterRateCards(ctx context.Context, userID string) {
	if h.DB == nil || userID == "" {
		return
	}
	type starter struct {
		name string
		unit string
		rate int64
		desc string
	}
	defaults := []starter{
		{"Landing Page React / Vite", "project", 3500000, "Desain responsif, optimasi performa, form kontak"},
		{"Backend REST API (Go + PostgreSQL)", "project", 5000000, "Arsitektur REST API, autentikasi, dokumentasi"},
		{"Integrasi Payment Gateway (Midtrans)", "module", 1500000, "Snap payment link, webhook verifikasi otomatis"},
		{"Desain UI/UX Sistem Dashboard", "project", 2500000, "Wireframe hingga high-fidelity prototype Figma"},
	}
	for _, d := range defaults {
		_, _ = h.DB.Exec(ctx,
			`INSERT INTO rate_cards (id, user_id, service_name, unit, rate_idr, description)
			 VALUES ($1, $2, $3, $4, $5, $6)`,
			uuid.NewString(), userID, d.name, d.unit, d.rate, d.desc,
		)
	}
}
