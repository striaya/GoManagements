package controllers

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"gomanagement/database"
	"gomanagement/models"
)

type RoleRequest struct {
	Name string `json:"name" binding:"required"`
}

type StatusRequest struct {
	Name     string `json:"name" binding:"required"`
	Color    string `json:"color"`
	Position int    `json:"position"`
}

type PriorityRequest struct {
	Name  string `json:"name" binding:"required"`
	Level int    `json:"level"`
}

func requireAdmin(c *gin.Context) (uint, bool) {
	userID, ok := taskActorID(c)
	if !ok {
		return 0, false
	}
	var user models.User
	if err := database.DB.Preload("Role").First(&user, userID).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Akun tidak ditemukan atau sudah tidak aktif"})
		return 0, false
	}
	if user.Role.Name != "admin" {
		c.JSON(http.StatusForbidden, gin.H{"message": "Endpoint ini hanya untuk admin"})
		return 0, false
	}
	return userID, true
}

func GetRoles(c *gin.Context) {
	if _, ok := taskActorID(c); !ok {
		return
	}
	var roles []models.Role
	if err := database.DB.Order("id ASC").Find(&roles).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil role"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Role berhasil diambil", "roles": roles})
}

func GetRole(c *gin.Context) {
	if _, ok := taskActorID(c); !ok {
		return
	}
	var role models.Role
	if err := database.DB.First(&role, c.Param("roleId")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Role tidak ditemukan"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Role berhasil ditemukan", "role": role})
}

func CreateRole(c *gin.Context) {
	if _, ok := requireAdmin(c); !ok {
		return
	}
	var req RoleRequest
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Nama role wajib diisi", "error": errorString(err)})
		return
	}
	role := models.Role{Name: strings.TrimSpace(req.Name)}
	if err := database.DB.Create(&role).Error; err != nil {
		c.JSON(http.StatusConflict, gin.H{"message": "Gagal membuat role; nama mungkin sudah digunakan", "error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"message": "Role berhasil dibuat", "role": role})
}

func UpdateRole(c *gin.Context) {
	if _, ok := requireAdmin(c); !ok {
		return
	}
	var role models.Role
	if err := database.DB.First(&role, c.Param("roleId")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Role tidak ditemukan"})
		return
	}
	var req RoleRequest
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Nama role wajib diisi", "error": errorString(err)})
		return
	}
	newName := strings.TrimSpace(req.Name)
	if role.Name == "admin" && newName != "admin" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Nama role admin tidak dapat diubah"})
		return
	}
	role.Name = newName
	if err := database.DB.Save(&role).Error; err != nil {
		c.JSON(http.StatusConflict, gin.H{"message": "Gagal memperbarui role; nama mungkin sudah digunakan"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Role berhasil diperbarui", "role": role})
}

func DeleteRole(c *gin.Context) {
	if _, ok := requireAdmin(c); !ok {
		return
	}
	var role models.Role
	if err := database.DB.First(&role, c.Param("roleId")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Role tidak ditemukan"})
		return
	}
	if role.Name == "admin" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Role admin tidak dapat dihapus"})
		return
	}
	var userCount int64
	if err := database.DB.Unscoped().Model(&models.User{}).Where("role_id = ?", role.ID).Count(&userCount).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal memeriksa user pada role"})
		return
	}
	if userCount > 0 {
		c.JSON(http.StatusConflict, gin.H{"message": "Role masih digunakan oleh user"})
		return
	}
	if err := database.DB.Unscoped().Delete(&role).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menghapus role"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Role berhasil dihapus"})
}

func GetStatuses(c *gin.Context) {
	if _, ok := taskActorID(c); !ok {
		return
	}
	var statuses []models.Status
	if err := database.DB.Order("position ASC, id ASC").Find(&statuses).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil status"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Status berhasil diambil", "statuses": statuses})
}

func GetStatus(c *gin.Context) {
	if _, ok := taskActorID(c); !ok {
		return
	}
	var status models.Status
	if err := database.DB.First(&status, c.Param("statusId")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Status tidak ditemukan"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Status berhasil ditemukan", "status": status})
}

func CreateStatus(c *gin.Context) {
	if _, ok := requireAdmin(c); !ok {
		return
	}
	var req StatusRequest
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Nama status wajib diisi", "error": errorString(err)})
		return
	}
	status := models.Status{Name: strings.TrimSpace(req.Name), Color: req.Color, Position: req.Position}
	if err := database.DB.Create(&status).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal membuat status", "error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"message": "Status berhasil dibuat", "status": status})
}

func UpdateStatus(c *gin.Context) {
	if _, ok := requireAdmin(c); !ok {
		return
	}
	var status models.Status
	if err := database.DB.First(&status, c.Param("statusId")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Status tidak ditemukan"})
		return
	}
	var req StatusRequest
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Nama status wajib diisi", "error": errorString(err)})
		return
	}
	status.Name = strings.TrimSpace(req.Name)
	status.Color = req.Color
	status.Position = req.Position
	if err := database.DB.Save(&status).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal memperbarui status"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Status berhasil diperbarui", "status": status})
}

func DeleteStatus(c *gin.Context) {
	if _, ok := requireAdmin(c); !ok {
		return
	}
	var status models.Status
	if err := database.DB.First(&status, c.Param("statusId")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Status tidak ditemukan"})
		return
	}
	var taskCount int64
	if err := database.DB.Unscoped().Model(&models.Task{}).Where("status_id = ?", status.ID).Count(&taskCount).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal memeriksa penggunaan status"})
		return
	}
	if taskCount > 0 {
		c.JSON(http.StatusConflict, gin.H{"message": "Status masih digunakan oleh task"})
		return
	}
	if err := database.DB.Delete(&status).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menghapus status"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Status berhasil dihapus"})
}

func GetPriorities(c *gin.Context) {
	if _, ok := taskActorID(c); !ok {
		return
	}
	var priorities []models.Priority
	if err := database.DB.Order("level ASC, id ASC").Find(&priorities).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil priority"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Priority berhasil diambil", "priorities": priorities})
}

func GetPriority(c *gin.Context) {
	if _, ok := taskActorID(c); !ok {
		return
	}
	var priority models.Priority
	if err := database.DB.First(&priority, c.Param("priorityId")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Priority tidak ditemukan"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Priority berhasil ditemukan", "priority": priority})
}

func CreatePriority(c *gin.Context) {
	if _, ok := requireAdmin(c); !ok {
		return
	}
	var req PriorityRequest
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Nama priority wajib diisi", "error": errorString(err)})
		return
	}
	priority := models.Priority{Name: strings.TrimSpace(req.Name), Level: req.Level}
	if err := database.DB.Create(&priority).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal membuat priority", "error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, gin.H{"message": "Priority berhasil dibuat", "priority": priority})
}

func UpdatePriority(c *gin.Context) {
	if _, ok := requireAdmin(c); !ok {
		return
	}
	var priority models.Priority
	if err := database.DB.First(&priority, c.Param("priorityId")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Priority tidak ditemukan"})
		return
	}
	var req PriorityRequest
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Name) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Nama priority wajib diisi", "error": errorString(err)})
		return
	}
	priority.Name = strings.TrimSpace(req.Name)
	priority.Level = req.Level
	if err := database.DB.Save(&priority).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal memperbarui priority"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Priority berhasil diperbarui", "priority": priority})
}

func DeletePriority(c *gin.Context) {
	if _, ok := requireAdmin(c); !ok {
		return
	}
	var priority models.Priority
	if err := database.DB.First(&priority, c.Param("priorityId")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"message": "Priority tidak ditemukan"})
		return
	}
	var taskCount int64
	if err := database.DB.Unscoped().Model(&models.Task{}).Where("priority_id = ?", priority.ID).Count(&taskCount).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal memeriksa penggunaan priority"})
		return
	}
	if taskCount > 0 {
		c.JSON(http.StatusConflict, gin.H{"message": "Priority masih digunakan oleh task"})
		return
	}
	if err := database.DB.Delete(&priority).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menghapus priority"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Priority berhasil dihapus"})
}
