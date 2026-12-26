const express = require('express');
const router = express.Router();
const pesananController = require('../controllers/pesananController');
const { verifyToken } = require('../middlewares/authMiddleware');
const { onlineOrderRateLimit, uploadBuktiRateLimit } = require('../middlewares/rateLimitMiddleware');

// Public routes for online customers
router.post('/online', onlineOrderRateLimit, pesananController.createPesananOnline);
router.post('/upload-bukti', uploadBuktiRateLimit, pesananController.uploadBuktiTransfer);
router.get('/status/:id', pesananController.cekStatusPesanan);

// Protected routes - Kasir & Super Admin
router.use(verifyToken);

router.post('/', pesananController.createPesanan);
router.get('/antrian', pesananController.getAntrian);
router.get('/rekap-harian', pesananController.getRekapHarian);
router.put('/:id/status', pesananController.selesaikanPesanan);
router.delete('/:id/batal', pesananController.batalkanPesanan);

module.exports = router;
