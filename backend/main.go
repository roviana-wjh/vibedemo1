package main

import (
	"database/sql"
	"errors"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	_ "modernc.org/sqlite"
)

type APIResponse struct {
	Success bool        `json:"success"`
	Data    interface{} `json:"data,omitempty"`
	Message string      `json:"message,omitempty"`
	Errors  interface{} `json:"errors,omitempty"`
}

type FoodItem struct {
	ID             int64  `json:"id"`
	Name           string `json:"name"`
	Category       string `json:"category"`
	Quantity       string `json:"quantity"`
	ProductionDate string `json:"productionDate"`
	ExpiryDate     string `json:"expiryDate"`
	Notes          string `json:"notes"`
	CreatedAt      string `json:"createdAt"`
	UpdatedAt      string `json:"updatedAt"`
}

type FoodItemInput struct {
	Name           string `json:"name"`
	Category       string `json:"category"`
	Quantity       string `json:"quantity"`
	ProductionDate string `json:"productionDate"`
	ExpiryDate     string `json:"expiryDate"`
	Notes          string `json:"notes"`
}

type Profile struct {
	ID        int64  `json:"id"`
	Name      string `json:"name"`
	Email     string `json:"email"`
	AvatarURL string `json:"avatarUrl"`
	Phone     string `json:"phone"`
	Bio       string `json:"bio"`
}

type ProfileInput struct {
	Name      string `json:"name"`
	AvatarURL string `json:"avatarUrl"`
	Phone     string `json:"phone"`
	Bio       string `json:"bio"`
}

func main() {
	dbPath := os.Getenv("DATABASE_PATH")
	if dbPath == "" {
		dbPath = "app.db"
	}

	db, err := openDatabase(dbPath)
	if err != nil {
		log.Fatalf("open database: %v", err)
	}
	defer db.Close()

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	router := setupRouter(db)
	if err := router.Run(":" + port); err != nil {
		log.Fatalf("run server: %v", err)
	}
}

func openDatabase(path string) (*sql.DB, error) {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	if err := migrate(db); err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}

func setupRouter(db *sql.DB) *gin.Engine {
	router := gin.Default()
	router.Use(cors.New(cors.Config{
		AllowOrigins:     []string{"http://localhost:5173", "http://127.0.0.1:5173"},
		AllowMethods:     []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept"},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	}))

	api := router.Group("/api")
	api.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, APIResponse{Success: true, Data: gin.H{"status": "ok"}})
	})
	api.GET("/profile", getProfile(db))
	api.PUT("/profile", updateProfile(db))
	api.GET("/items", listItems(db))
	api.POST("/items", createItem(db))
	api.DELETE("/items/:id", deleteItem(db))

	return router
}

func migrate(db *sql.DB) error {
	_, err := db.Exec(`
CREATE TABLE IF NOT EXISTS items (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	name TEXT NOT NULL,
	category TEXT NOT NULL DEFAULT '',
	quantity TEXT NOT NULL DEFAULT '',
	production_date TEXT NOT NULL DEFAULT '',
	expiry_date TEXT NOT NULL,
	notes TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS profiles (
	id INTEGER PRIMARY KEY,
	name TEXT NOT NULL,
	email TEXT NOT NULL,
	avatar_url TEXT NOT NULL DEFAULT '',
	phone TEXT NOT NULL DEFAULT '',
	bio TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);
`)
	if err != nil {
		return err
	}

	now := time.Now().UTC().Format(time.RFC3339)
	_, err = db.Exec(`
INSERT OR IGNORE INTO profiles (id, name, email, avatar_url, phone, bio, created_at, updated_at)
VALUES (1, '张三', 'user@example.com', '', '', '', ?, ?)
`, now, now)
	return err
}

func getProfile(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		profile, err := getProfileRow(db)
		if err != nil {
			c.JSON(http.StatusInternalServerError, APIResponse{Success: false, Message: "Failed to load profile"})
			return
		}

		c.JSON(http.StatusOK, APIResponse{Success: true, Data: profile})
	}
}

func updateProfile(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var input ProfileInput
		if err := c.ShouldBindJSON(&input); err != nil {
			c.JSON(http.StatusBadRequest, APIResponse{Success: false, Message: "Invalid request body"})
			return
		}

		input = normalizeProfileInput(input)
		if validationErrors := validateProfile(input); len(validationErrors) > 0 {
			c.JSON(http.StatusBadRequest, APIResponse{Success: false, Message: "Validation failed", Errors: validationErrors})
			return
		}

		now := time.Now().UTC().Format(time.RFC3339)
		result, err := db.Exec(`
UPDATE profiles
SET name = ?, avatar_url = ?, phone = ?, bio = ?, updated_at = ?
WHERE id = 1
`, input.Name, input.AvatarURL, input.Phone, input.Bio, now)
		if err != nil {
			c.JSON(http.StatusInternalServerError, APIResponse{Success: false, Message: "Failed to update profile"})
			return
		}
		rowsAffected, _ := result.RowsAffected()
		if rowsAffected == 0 {
			c.JSON(http.StatusNotFound, APIResponse{Success: false, Message: "Profile not found"})
			return
		}

		profile, err := getProfileRow(db)
		if err != nil {
			c.JSON(http.StatusInternalServerError, APIResponse{Success: false, Message: "Failed to load updated profile"})
			return
		}
		c.JSON(http.StatusOK, APIResponse{Success: true, Data: profile, Message: "Profile updated successfully"})
	}
}

func listItems(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		rows, err := db.Query(`
SELECT id, name, category, quantity, production_date, expiry_date, notes, created_at, updated_at
FROM items
ORDER BY date(expiry_date) ASC, id ASC
`)
		if err != nil {
			c.JSON(http.StatusInternalServerError, APIResponse{Success: false, Message: "Failed to load items"})
			return
		}
		defer rows.Close()

		items := make([]FoodItem, 0)
		for rows.Next() {
			var item FoodItem
			if err := rows.Scan(&item.ID, &item.Name, &item.Category, &item.Quantity, &item.ProductionDate, &item.ExpiryDate, &item.Notes, &item.CreatedAt, &item.UpdatedAt); err != nil {
				c.JSON(http.StatusInternalServerError, APIResponse{Success: false, Message: "Failed to read items"})
				return
			}
			items = append(items, item)
		}

		c.JSON(http.StatusOK, APIResponse{Success: true, Data: items})
	}
}

func createItem(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		var input FoodItemInput
		if err := c.ShouldBindJSON(&input); err != nil {
			c.JSON(http.StatusBadRequest, APIResponse{Success: false, Message: "Invalid request body"})
			return
		}
		if validationErrors := validateItem(input); len(validationErrors) > 0 {
			c.JSON(http.StatusBadRequest, APIResponse{Success: false, Message: "Validation failed", Errors: validationErrors})
			return
		}

		now := time.Now().UTC().Format(time.RFC3339)
		result, err := db.Exec(`
INSERT INTO items (name, category, quantity, production_date, expiry_date, notes, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`, input.Name, input.Category, input.Quantity, input.ProductionDate, input.ExpiryDate, input.Notes, now, now)
		if err != nil {
			c.JSON(http.StatusInternalServerError, APIResponse{Success: false, Message: "Failed to create item"})
			return
		}

		id, _ := result.LastInsertId()
		item, err := getItemByID(db, id)
		if err != nil {
			c.JSON(http.StatusInternalServerError, APIResponse{Success: false, Message: "Failed to load created item"})
			return
		}
		c.JSON(http.StatusCreated, APIResponse{Success: true, Data: item, Message: "Item created successfully"})
	}
}

func deleteItem(db *sql.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		result, err := db.Exec("DELETE FROM items WHERE id = ?", c.Param("id"))
		if err != nil {
			c.JSON(http.StatusInternalServerError, APIResponse{Success: false, Message: "Failed to delete item"})
			return
		}
		rowsAffected, _ := result.RowsAffected()
		if rowsAffected == 0 {
			c.JSON(http.StatusNotFound, APIResponse{Success: false, Message: "Item not found"})
			return
		}
		c.JSON(http.StatusOK, APIResponse{Success: true, Message: "Item deleted successfully"})
	}
}

func getProfileRow(db *sql.DB) (Profile, error) {
	var profile Profile
	err := db.QueryRow(`
SELECT id, name, email, avatar_url, phone, bio
FROM profiles
WHERE id = 1
`).Scan(&profile.ID, &profile.Name, &profile.Email, &profile.AvatarURL, &profile.Phone, &profile.Bio)
	return profile, err
}

func getItemByID(db *sql.DB, id int64) (FoodItem, error) {
	var item FoodItem
	err := db.QueryRow(`
SELECT id, name, category, quantity, production_date, expiry_date, notes, created_at, updated_at
FROM items
WHERE id = ?
`, id).Scan(&item.ID, &item.Name, &item.Category, &item.Quantity, &item.ProductionDate, &item.ExpiryDate, &item.Notes, &item.CreatedAt, &item.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return item, err
	}
	return item, err
}

func normalizeProfileInput(input ProfileInput) ProfileInput {
	input.Name = strings.TrimSpace(input.Name)
	input.AvatarURL = strings.TrimSpace(input.AvatarURL)
	input.Phone = strings.TrimSpace(input.Phone)
	input.Bio = strings.TrimSpace(input.Bio)
	return input
}

func validateProfile(input ProfileInput) map[string]string {
	errs := map[string]string{}
	if input.Name == "" {
		errs["name"] = "Name is required"
	}
	if len(input.Name) > 80 {
		errs["name"] = "Name must be 80 characters or fewer"
	}
	if len(input.AvatarURL) > 500 {
		errs["avatarUrl"] = "Avatar URL must be 500 characters or fewer"
	}
	if len(input.Phone) > 30 {
		errs["phone"] = "Phone must be 30 characters or fewer"
	}
	if len(input.Bio) > 500 {
		errs["bio"] = "Bio must be 500 characters or fewer"
	}
	return errs
}

func validateItem(input FoodItemInput) map[string]string {
	errs := map[string]string{}
	if input.Name == "" {
		errs["name"] = "Name is required"
	}
	if input.ExpiryDate == "" {
		errs["expiryDate"] = "Expiry date is required"
	} else if _, err := time.Parse("2006-01-02", input.ExpiryDate); err != nil {
		errs["expiryDate"] = "Expiry date must use YYYY-MM-DD"
	}
	if input.ProductionDate != "" {
		if _, err := time.Parse("2006-01-02", input.ProductionDate); err != nil {
			errs["productionDate"] = "Production date must use YYYY-MM-DD"
		}
	}
	return errs
}
