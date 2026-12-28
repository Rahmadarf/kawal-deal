package handlers

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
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

// currentUserID resolves the authenticated user's UUID from JWT.
// Falls back to DemoUserID when no Authorization token is supplied (keeps Demo/backward-compat smooth).
func (h *Handler) currentUserID(c echo.Context) string {
	tok := extractBearerToken(c)
	if tok == "" {
		return DemoUserID
	}
	claims, err := h.verifyJWT(tok)
	if err != nil || claims.Sub == "" {
		return DemoUserID
	}
	return claims.Sub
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
		return c.JSON(http.StatusInternalServerError, map[string]string{"error": "gagal membuat akun: " + err.Error()})
	}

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
