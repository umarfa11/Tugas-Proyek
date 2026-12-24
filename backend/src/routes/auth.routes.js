const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');

const { verifyToken, verifyRole } = require('../middlewares/authMiddleware');
const upload = require('../middlewares/uploadMiddleware');

// Public Routes
router.post('/register', authController.register); // Or this could be protected, but keeping public for now
router.post('/login', authController.login);
router.get('/qris', authController.getQrisToko);

// Authenticated Session Check (dipakai untuk auto-logout kasir saat ditutup admin)
router.get('/me', verifyToken, authController.getMe);

// Protected Admin Routes
router.get('/users', verifyToken, verifyRole(['super_admin']), authController.getUsers);
router.get('/jadwal', verifyToken, verifyRole(['super_admin']), authController.getJadwalToko);
router.put('/jadwal', verifyToken, verifyRole(['super_admin']), authController.updateJadwalToko);
router.put('/qris', verifyToken, verifyRole(['super_admin']), upload.single('qrisImage'), authController.updateQrisToko);
router.patch('/kasir/status-all', verifyToken, verifyRole(['super_admin']), authController.toggleAllKasirStatus);
router.patch('/users/:id/status', verifyToken, verifyRole(['super_admin']), authController.toggleUserStatus);
router.delete('/users/:id', verifyToken, verifyRole(['super_admin']), authController.deleteUser);
router.put('/users/:id', verifyToken, verifyRole(['super_admin']), authController.updateUser);

module.exports = router;
