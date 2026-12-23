const jwt = require('jsonwebtoken');
const prisma = require('../config/db');
const { getStoreSchedule } = require('../utils/storeSchedule');

const verifyToken = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1]; // Format: Bearer <token>

  if (!token) {
    return res.status(403).json({ message: 'A token is required for authentication' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Cek status akun terbaru di database (mendukung fitur Buka/Tutup kasir jika lupa logout)
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: { id: true, nama: true, username: true, role: true, isActive: true }
    });

    if (!user) {
      return res.status(401).json({
        message: 'Akun tidak ditemukan atau telah dihapus. Silakan login kembali.',
        code: 'ACCOUNT_NOT_FOUND'
      });
    }

    if (user.role === 'kasir') {
      if (!user.isActive) {
        return res.status(401).json({
          message: 'Akses kasir sedang ditutup oleh Admin. Anda telah dikeluarkan otomatis.',
          code: 'KASIR_CLOSED'
        });
      }

      const schedule = await getStoreSchedule();
      if (schedule.autoJadwal && !schedule.isWithinHours) {
        return res.status(401).json({
          message: `Akses kasir tutup otomatis (di luar jam operasional ${schedule.jamBuka} - ${schedule.jamTutup} WIB).`,
          code: 'KASIR_CLOSED'
        });
      }
    }

    req.user = user; // { id, nama, username, role, isActive }
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Sesi telah berakhir. Silakan login kembali.', code: 'INVALID_TOKEN' });
    }
    console.error('Error in verifyToken:', err);
    return res.status(500).json({ message: 'Internal server error' });
  }
  return next();
};

const verifyRole = (roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Forbidden: You do not have the required role' });
    }
    next();
  };
};

module.exports = {
  verifyToken,
  verifyRole
};
