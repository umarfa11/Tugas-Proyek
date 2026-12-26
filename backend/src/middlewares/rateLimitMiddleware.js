const requestStore = new Map();

/**
 * Simple in-memory rate limiter middleware (supports Vercel x-forwarded-for)
 */
const createRateLimiter = ({ windowMs, maxRequests, message }) => {
  return (req, res, next) => {
    const forwarded = req.headers['x-forwarded-for'];
    const clientIp = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : null) || req.ip || 'unknown';
    const key = `${req.baseUrl}${req.path}:${clientIp}`;
    const now = Date.now();

    const record = requestStore.get(key);
    if (!record || now > record.resetAt) {
      requestStore.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (record.count >= maxRequests) {
      const waitSeconds = Math.ceil((record.resetAt - now) / 1000);
      return res.status(429).json({
        message: message || `Terlalu banyak permintaan. Coba lagi dalam ${waitSeconds} detik.`
      });
    }

    record.count += 1;
    return next();
  };
};

const onlineOrderRateLimit = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 menit
  maxRequests: 5, // Maksimal 5 pesanan online per 5 menit per IP
  message: 'Terlalu banyak pesanan dari perangkat ini. Silakan tunggu 5 menit sebelum memesan lagi.'
});

const uploadBuktiRateLimit = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 menit
  maxRequests: 15, // Maksimal 15 upload bukti per 5 menit per IP
  message: 'Terlalu banyak percobaan unggah bukti. Silakan tunggu sebentar.'
});

module.exports = {
  createRateLimiter,
  onlineOrderRateLimit,
  uploadBuktiRateLimit
};
