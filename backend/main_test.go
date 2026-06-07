package main

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestGetProfileReturnsDefaultProfile(t *testing.T) {
	router, db := setupTestRouter(t)
	defer db.Close()

	req := httptest.NewRequest(http.MethodGet, "/api/profile", nil)
	res := httptest.NewRecorder()

	router.ServeHTTP(res, req)

	if res.Code != http.StatusOK {
		t.Fatalf("expected status %d, got %d: %s", http.StatusOK, res.Code, res.Body.String())
	}

	var body struct {
		Success bool    `json:"success"`
		Data    Profile `json:"data"`
	}
	if err := json.Unmarshal(res.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if !body.Success {
		t.Fatal("expected success response")
	}
	if body.Data.ID != 1 || body.Data.Name != "张三" || body.Data.Email != "user@example.com" {
		t.Fatalf("unexpected default profile: %+v", body.Data)
	}
	if body.Data.AvatarURL != "" || body.Data.Phone != "" || body.Data.Bio != "" {
		t.Fatalf("expected empty optional profile fields, got %+v", body.Data)
	}
}

func TestUpdateProfileDoesNotModifyEmail(t *testing.T) {
	router, db := setupTestRouter(t)
	defer db.Close()

	payload := []byte(`{
		"name": "李四",
		"email": "changed@example.com",
		"avatarUrl": "https://example.com/avatar.png",
		"phone": "13800138000",
		"bio": "Fresh food fan"
	}`)
	req := httptest.NewRequest(http.MethodPut, "/api/profile", bytes.NewReader(payload))
	req.Header.Set("Content-Type", "application/json")
	res := httptest.NewRecorder()

	router.ServeHTTP(res, req)

	if res.Code != http.StatusOK {
		t.Fatalf("expected status %d, got %d: %s", http.StatusOK, res.Code, res.Body.String())
	}

	var body struct {
		Success bool    `json:"success"`
		Data    Profile `json:"data"`
	}
	if err := json.Unmarshal(res.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if !body.Success {
		t.Fatal("expected success response")
	}
	if body.Data.Name != "李四" || body.Data.AvatarURL != "https://example.com/avatar.png" || body.Data.Phone != "13800138000" || body.Data.Bio != "Fresh food fan" {
		t.Fatalf("profile was not updated correctly: %+v", body.Data)
	}
	if body.Data.Email != "user@example.com" {
		t.Fatalf("email should be read-only, got %q", body.Data.Email)
	}
}

func TestUpdateProfileValidatesName(t *testing.T) {
	router, db := setupTestRouter(t)
	defer db.Close()

	req := httptest.NewRequest(http.MethodPut, "/api/profile", bytes.NewReader([]byte(`{"name":"   ","avatarUrl":"","phone":"","bio":""}`)))
	req.Header.Set("Content-Type", "application/json")
	res := httptest.NewRecorder()

	router.ServeHTTP(res, req)

	if res.Code != http.StatusBadRequest {
		t.Fatalf("expected status %d, got %d: %s", http.StatusBadRequest, res.Code, res.Body.String())
	}

	var body struct {
		Success bool              `json:"success"`
		Message string            `json:"message"`
		Errors  map[string]string `json:"errors"`
	}
	if err := json.Unmarshal(res.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if body.Success {
		t.Fatal("expected failed response")
	}
	if body.Message != "Validation failed" || body.Errors["name"] != "Name is required" {
		t.Fatalf("unexpected validation response: %+v", body)
	}
}

func setupTestRouter(t *testing.T) (*gin.Engine, *sql.DB) {
	t.Helper()
	gin.SetMode(gin.TestMode)

	db, err := openDatabase(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatalf("open test database: %v", err)
	}

	return setupRouter(db), db
}
