package controllers

import (
	"errors"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"gomanagement/database"
	"gomanagement/models"
	"gorm.io/gorm"
)

type UpdateManagedUserRequest struct {
	Name     string `json:"name" binding:"required"`
	Email    string `json:"email" binding:"required,email"`
	RoleID   uint   `json:"role_id" binding:"required"`
	Password string `json:"password"`
}

type ManagedUserResponse struct {
	ID        uint   `json:"id"`
	Name      string `json:"name"`
	Email     string `json:"email"`
	Avatar    string `json:"avatar"`
	RoleID    uint   `json:"role_id"`
	Role      string `json:"role"`
	CreatedAt string `json:"created_at"`
}

func managedUserResponse(user models.User) ManagedUserResponse {
	return ManagedUserResponse{
		ID:        user.ID,
		Name:      user.Name,
		Email:     user.Email,
		Avatar:    user.Avatar,
		RoleID:    user.RoleID,
		Role:      user.Role.Name,
		CreatedAt: user.CreatedAt.Format("2006-01-02T15:04:05Z07:00"),
	}
}

func managedUserQuery() *gorm.DB {
	return database.DB.Preload("Role")
}

func GetManagedUsers(c *gin.Context) {
	if _, ok := requireAdmin(c); !ok {
		return
	}
	var users []models.User
	if err := managedUserQuery().Order("id ASC").Find(&users).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil daftar user"})
		return
	}
	response := make([]ManagedUserResponse, 0, len(users))
	for _, user := range users {
		response = append(response, managedUserResponse(user))
	}
	c.JSON(http.StatusOK, gin.H{"message": "User berhasil diambil", "users": response})
}

func GetManagedUser(c *gin.Context) {
	if _, ok := requireAdmin(c); !ok {
		return
	}
	var user models.User
	if err := managedUserQuery().First(&user, c.Param("userId")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "User tidak ditemukan"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "User berhasil ditemukan", "user": managedUserResponse(user)})
}

func adminCount() (int64, error) {
	var adminRole models.Role
	if err := database.DB.Where("name = ?", "admin").First(&adminRole).Error; err != nil {
		return 0, err
	}
	var count int64
	err := database.DB.Model(&models.User{}).Where("role_id = ?", adminRole.ID).Count(&count).Error
	return count, err
}

func UpdateManagedUser(c *gin.Context) {
	if _, ok := requireAdmin(c); !ok {
		return
	}
	var user models.User
	if err := database.DB.First(&user, c.Param("userId")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "User tidak ditemukan"})
		return
	}
	var req UpdateManagedUserRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Data user tidak valid", "error": err.Error()})
		return
	}
	if strings.TrimSpace(req.Name) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Nama user wajib diisi"})
		return
	}
	if req.Password != "" && len(req.Password) < 8 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Password minimal 8 karakter"})
		return
	}
	var role models.Role
	if err := database.DB.First(&role, req.RoleID).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Role tidak ditemukan"})
		return
	}
	newEmail := strings.TrimSpace(req.Email)
	var existing models.User
	err := database.DB.Where("email = ? AND id <> ?", newEmail, user.ID).First(&existing).Error
	if err == nil {
		c.JSON(http.StatusConflict, gin.H{"message": "Email sudah digunakan"})
		return
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal memeriksa email user"})
		return
	}
	if user.RoleID != req.RoleID {
		var currentRole models.Role
		if err := database.DB.First(&currentRole, user.RoleID).Error; err == nil && currentRole.Name == "admin" {
			count, err := adminCount()
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal memeriksa jumlah admin"})
				return
			}
			if count <= 1 {
				c.JSON(http.StatusConflict, gin.H{"message": "Admin terakhir tidak dapat diturunkan rolenya"})
				return
			}
		}
	}

	user.Name = strings.TrimSpace(req.Name)
	user.Email = newEmail
	user.RoleID = req.RoleID
	if req.Password != "" {
		hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal memproses password baru"})
			return
		}
		user.Password = string(hashedPassword)
	}
	if err := database.DB.Save(&user).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal memperbarui user"})
		return
	}
	if err := managedUserQuery().First(&user, user.ID).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "User diperbarui, tetapi gagal mengambil datanya"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "User berhasil diperbarui", "user": managedUserResponse(user)})
}

func DeleteManagedUser(c *gin.Context) {
	actorID, ok := requireAdmin(c)
	if !ok {
		return
	}
	var user models.User
	if err := database.DB.First(&user, c.Param("userId")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "User tidak ditemukan"})
		return
	}
	if user.ID == actorID {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Admin tidak dapat menghapus akunnya sendiri"})
		return
	}
	var role models.Role
	if err := database.DB.First(&role, user.RoleID).Error; err == nil && role.Name == "admin" {
		count, err := adminCount()
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal memeriksa jumlah admin"})
			return
		}
		if count <= 1 {
			c.JSON(http.StatusConflict, gin.H{"message": "Admin terakhir tidak dapat dihapus"})
			return
		}
	}
	if err := database.DB.Delete(&user).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menonaktifkan user"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "User berhasil dinonaktifkan"})
}
