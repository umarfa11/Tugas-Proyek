const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../config/db');
const { TIME_REGEX, getStoreSchedule, getStoreOpenStatus } = require('../utils/storeSchedule');

const BCRYPT_REGEX = /^\$2[aby]\$\d{2}\$.{53}$/;

const normalizeUsername = (value) => String(value || '').trim().replace(/^@+/, '').trim();

const findUserByUsername = async (rawUsername) => {
  const trimmed = String(rawUsername || '').trim();
  const cleaned = normalizeUsername(rawUsername);

  if (!cleaned) return null;

  let user = await prisma.user.findUnique({ where: { username: trimmed } });
  if (user) return user;

  if (cleaned !== trimmed) {
    user = await prisma.user.findUnique({ where: { username: cleaned } });
    if (user) return user;
  }

  // Fallback jika data di database memiliki huruf kapital berbeda atau spasi tidak sengaja
  const allUsers = await prisma.user.findMany({
    select: { id: true, username: true }
  });
  const matched = allUsers.find(
    (u) => normalizeUsername(u.username).toLowerCase() === cleaned.toLowerCase()
  );

  if (!matched) return null;
  return prisma.user.findUnique({ where: { id: matched.id } });
};

const register = async (req, res) => {
  try {
    const { nama, username, password, role } = req.body;
    const cleanNama = String(nama || '').trim();
    const cleanUsername = normalizeUsername(username);
    const cleanPassword = String(password || '').trim();

    // Basic validation
    if (!cleanNama || !cleanUsername || !cleanPassword || !role) {
      return res.status(400).json({ message: 'Semua field wajib diisi' });
    }

    // Check if user already exists (case-insensitive & trimmed)
    const existingUser = await findUserByUsername(cleanUsername);

    if (existingUser) {
      return res.status(400).json({ message: 'Username sudah digunakan' });
    }

    // Hash password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(cleanPassword, saltRounds);

    // Create user
    const newUser = await prisma.user.create({
      data: {
        nama: cleanNama,
        username: cleanUsername,
        password: hashedPassword,
        role,
        isActive: true
      }
    });

    res.status(201).json({
      message: 'User registered successfully',
      user: {
        id: newUser.id,
        nama: newUser.nama,
        username: newUser.username,
        role: newUser.role,
        isActive: newUser.isActive
      }
    });
  } catch (error) {
    console.error('Error in register:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const login = async (req, res) => {
  try {
    const { username, password } = req.body;
    const rawUsername = String(username || '').trim();
    const rawPassword = String(password || '');

    if (!rawUsername || !rawPassword) {
      return res.status(400).json({ message: 'Username dan password wajib diisi' });
    }

    // Find user (mendukung trim spasi, awalan @, dan perbedaan huruf besar/kecil)
    const user = await findUserByUsername(rawUsername);

    if (!user) {
      return res.status(401).json({ message: 'Username tidak ditemukan. Periksa kembali username Anda.' });
    }

    // Verify password (mendukung bcrypt $2a$/$2b$/$2y$ maupun password plain-text yang diinput langsung ke database)
    let isPasswordValid = false;
    const storedPassword = String(user.password || '');

    if (BCRYPT_REGEX.test(storedPassword)) {
      const normalizedHash = storedPassword.startsWith('$2y$')
        ? `$2a$${storedPassword.slice(4)}`
        : storedPassword;
      isPasswordValid = await bcrypt.compare(rawPassword, normalizedHash);
      if (!isPasswordValid && rawPassword.trim() !== rawPassword) {
        isPasswordValid = await bcrypt.compare(rawPassword.trim(), normalizedHash);
      }
    } else {
      // Fallback jika akun dibuat manual di database tanpa hash bcrypt
      isPasswordValid =
        rawPassword === storedPassword ||
        rawPassword.trim() === storedPassword.trim();

      if (isPasswordValid) {
        try {
          const upgradedHash = await bcrypt.hash(rawPassword.trim(), 10);
          await prisma.user.update({
            where: { id: user.id },
            data: { password: upgradedHash }
          });
        } catch (upgradeErr) {
          console.warn('Gagal auto-upgrade hash password:', upgradeErr.message);
        }
      }
    }

    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Password salah. Silakan periksa kembali password Anda.' });
    }

    // Cek apakah akses kasir sedang ditutup oleh Super Admin atau di luar jam operasional
    if (user.role === 'kasir') {
      if (!user.isActive) {
        return res.status(403).json({
          message: 'Akses kasir sedang ditutup oleh Admin. Silakan hubungi Admin untuk membuka akses.',
          code: 'KASIR_CLOSED'
        });
      }

      const schedule = await getStoreSchedule();
      if (schedule.autoJadwal && !schedule.isWithinHours) {
        return res.status(403).json({
          message: `Toko sedang tutup (Jam operasional: ${schedule.jamBuka} - ${schedule.jamTutup} WIB).`,
          code: 'KASIR_CLOSED'
        });
      }
    }

    // Generate JWT
    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.status(200).json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        nama: user.nama,
        username: user.username,
        role: user.role,
        isActive: user.isActive
      }
    });
  } catch (error) {
    console.error('Error in login:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const getMe = async (req, res) => {
  res.status(200).json({ user: req.user });
};

const getUsers = async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        nama: true,
        username: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' }
    });
    res.status(200).json(users);
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const toggleUserStatus = async (req, res) => {
  try {
    const userId = parseInt(req.params.id);

    if (req.user && req.user.id === userId) {
      return res.status(400).json({ message: 'Tidak dapat menutup akun Anda sendiri' });
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: userId }
    });

    if (!targetUser) {
      return res.status(404).json({ message: 'User tidak ditemukan' });
    }

    if (targetUser.role === 'super_admin') {
      return res.status(400).json({ message: 'Akun Super Admin tidak dapat ditutup' });
    }

    const nextActive =
      typeof req.body?.isActive === 'boolean' ? req.body.isActive : !targetUser.isActive;

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: { isActive: nextActive },
      select: {
        id: true,
        nama: true,
        username: true,
        role: true,
        isActive: true,
        createdAt: true
      }
    });

    res.status(200).json({
      message: nextActive
        ? `Akses kasir ${updatedUser.nama} berhasil dibuka`
        : `Akses kasir ${updatedUser.nama} berhasil ditutup`,
      user: updatedUser
    });
  } catch (error) {
    console.error('Error toggling user status:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const toggleAllKasirStatus = async (req, res) => {
  try {
    if (typeof req.body?.isActive !== 'boolean') {
      return res.status(400).json({ message: 'Status isActive (boolean) wajib diisi' });
    }

    const nextActive = req.body.isActive;
    const result = await prisma.user.updateMany({
      where: { role: 'kasir' },
      data: { isActive: nextActive }
    });

    res.status(200).json({
      message: nextActive
        ? `Berhasil membuka akses ${result.count} akun kasir`
        : `Berhasil menutup akses ${result.count} akun kasir. Kasir yang lupa logout akan dikeluarkan otomatis.`,
      count: result.count,
      isActive: nextActive
    });
  } catch (error) {
    console.error('Error toggling all kasir status:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = parseInt(id);
    
    // Prevent self-deletion if we know the requester
    if (req.user && req.user.id === userId) {
      return res.status(400).json({ message: 'Tidak dapat menghapus akun Anda sendiri' });
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: userId }
    });

    if (!targetUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Check if user has associated transactions
    const relatedPesanan = await prisma.pesanan.findFirst({
      where: { userId }
    });

    if (relatedPesanan) {
      return res.status(400).json({ message: 'Tidak dapat menghapus pengguna karena memiliki riwayat transaksi aktif. Akun dengan transaksi harus dipertahankan untuk integritas laporan.' });
    }

    await prisma.user.delete({
      where: { id: userId }
    });

    res.status(200).json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Error deleting user:', error);
    // Handle Prisma ForeignKey constraint error gracefully just in case
    if (error.code === 'P2003') {
      return res.status(400).json({ message: 'Gagal menghapus! Pengguna ini terikat dengan data transaksi.' });
    }
    res.status(500).json({ message: 'Internal server error' });
  }
};

const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = parseInt(id);
    const { nama, username, password, role } = req.body;

    const targetUser = await prisma.user.findUnique({
      where: { id: userId }
    });

    if (!targetUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    const cleanNama = nama !== undefined ? String(nama).trim() : targetUser.nama;
    const cleanUsername = username !== undefined ? normalizeUsername(username) : targetUser.username;

    const dataToUpdate = {
      nama: cleanNama || targetUser.nama,
      role: role || targetUser.role
    };

    if (cleanUsername && cleanUsername.toLowerCase() !== normalizeUsername(targetUser.username).toLowerCase()) {
      const existingUser = await findUserByUsername(cleanUsername);
      if (existingUser && existingUser.id !== userId) {
        return res.status(400).json({ message: 'Username sudah digunakan' });
      }
      dataToUpdate.username = cleanUsername;
    } else if (cleanUsername && cleanUsername !== targetUser.username) {
      dataToUpdate.username = cleanUsername;
    }

    const cleanPassword = password ? String(password).trim() : '';
    if (cleanPassword) {
      const saltRounds = 10;
      dataToUpdate.password = await bcrypt.hash(cleanPassword, saltRounds);
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: dataToUpdate
    });

    res.status(200).json({
      message: 'User updated successfully',
      user: {
        id: updatedUser.id,
        nama: updatedUser.nama,
        username: updatedUser.username,
        role: updatedUser.role,
        isActive: updatedUser.isActive
      }
    });
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const getJadwalToko = async (req, res) => {
  try {
    const schedule = await getStoreSchedule();
    res.status(200).json(schedule);
  } catch (error) {
    console.error('Error getting store schedule:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const updateJadwalToko = async (req, res) => {
  try {
    const { autoJadwal, jamBuka, jamTutup } = req.body;

    if (jamBuka !== undefined && !TIME_REGEX.test(String(jamBuka))) {
      return res.status(400).json({ message: 'Format jam buka tidak valid (gunakan HH:MM)' });
    }
    if (jamTutup !== undefined && !TIME_REGEX.test(String(jamTutup))) {
      return res.status(400).json({ message: 'Format jam tutup tidak valid (gunakan HH:MM)' });
    }

    const current = await getStoreSchedule();
    await prisma.pengaturanToko.upsert({
      where: { id: 1 },
      update: {
        autoJadwal: typeof autoJadwal === 'boolean' ? autoJadwal : current.autoJadwal,
        jamBuka: jamBuka !== undefined ? String(jamBuka) : current.jamBuka,
        jamTutup: jamTutup !== undefined ? String(jamTutup) : current.jamTutup
      },
      create: {
        id: 1,
        autoJadwal: typeof autoJadwal === 'boolean' ? autoJadwal : false,
        jamBuka: jamBuka !== undefined ? String(jamBuka) : '08:00',
        jamTutup: jamTutup !== undefined ? String(jamTutup) : '21:00'
      }
    });

    const updated = await getStoreSchedule();
    res.status(200).json({
      message: updated.autoJadwal
        ? `Jadwal otomatis aktif (${updated.jamBuka} - ${updated.jamTutup} WIB)`
        : 'Jadwal otomatis dinonaktifkan',
      ...updated
    });
  } catch (error) {
    console.error('Error updating store schedule:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const getQrisToko = async (req, res) => {
  try {
    const [setting, openStatus] = await Promise.all([
      prisma.pengaturanToko.findUnique({
        where: { id: 1 },
        select: { qrisImage: true, noWaToko: true, alamatToko: true }
      }),
      getStoreOpenStatus()
    ]);
    res.status(200).json({
      qrisImage: setting?.qrisImage || null,
      noWaToko: setting?.noWaToko || null,
      alamatToko: setting?.alamatToko || null,
      isStoreOpen: openStatus.isStoreOpen,
      orderOnlineOpen: openStatus.orderOnlineOpen,
      wajibBuktiTransfer: openStatus.wajibBuktiTransfer,
      closedReason: openStatus.closedReason,
      autoJadwal: openStatus.autoJadwal,
      jamBuka: openStatus.jamBuka,
      jamTutup: openStatus.jamTutup
    });
  } catch (error) {
    console.error('Error getting QRIS image:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const updateQrisToko = async (req, res) => {
  try {
    const current = await prisma.pengaturanToko.findUnique({ where: { id: 1 } });
    let qrisImage = current?.qrisImage || null;
    let hasChanges = false;

    if (req.file) {
      qrisImage = req.file.path && req.file.path.startsWith('http')
        ? req.file.path
        : req.file.filename;
      hasChanges = true;
    } else if (req.body.removeImage === 'true') {
      qrisImage = null;
      hasChanges = true;
    }

    let noWaToko = current?.noWaToko || null;
    if (req.body.noWaToko !== undefined) {
      const cleaned = String(req.body.noWaToko).trim();
      noWaToko = cleaned || null;
      hasChanges = true;
    }

    let alamatToko = current?.alamatToko || null;
    if (req.body.alamatToko !== undefined) {
      const cleanedAlamat = String(req.body.alamatToko).trim();
      alamatToko = cleanedAlamat || null;
      hasChanges = true;
    }

    if (!hasChanges) {
      return res.status(400).json({ message: 'Tidak ada perubahan yang disimpan' });
    }

    const updated = await prisma.pengaturanToko.upsert({
      where: { id: 1 },
      update: { qrisImage, noWaToko, alamatToko },
      create: {
        id: 1,
        autoJadwal: false,
        jamBuka: '08:00',
        jamTutup: '21:00',
        qrisImage,
        noWaToko,
        alamatToko
      }
    });

    res.status(200).json({
      message: 'Pengaturan Toko berhasil disimpan',
      qrisImage: updated.qrisImage,
      noWaToko: updated.noWaToko,
      alamatToko: updated.alamatToko
    });
  } catch (error) {
    console.error('Error updating QRIS image:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const updateOrderOnlineSettings = async (req, res) => {
  try {
    const { orderOnlineOpen, wajibBuktiTransfer } = req.body;
    const current = await getStoreSchedule();

    const nextOrderOnlineOpen = typeof orderOnlineOpen === 'boolean' ? orderOnlineOpen : current.orderOnlineOpen;
    const nextWajibBukti = typeof wajibBuktiTransfer === 'boolean' ? wajibBuktiTransfer : current.wajibBuktiTransfer;

    await prisma.pengaturanToko.upsert({
      where: { id: 1 },
      update: {
        orderOnlineOpen: nextOrderOnlineOpen,
        wajibBuktiTransfer: nextWajibBukti
      },
      create: {
        id: 1,
        autoJadwal: false,
        jamBuka: '08:00',
        jamTutup: '21:00',
        orderOnlineOpen: nextOrderOnlineOpen,
        wajibBuktiTransfer: nextWajibBukti
      }
    });

    const openStatus = await getStoreOpenStatus();
    res.status(200).json({
      message: 'Pengaturan Order Online berhasil diperbarui',
      ...openStatus
    });
  } catch (error) {
    console.error('Error updating order online settings:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

module.exports = {
  register,
  login,
  getMe,
  getUsers,
  toggleUserStatus,
  toggleAllKasirStatus,
  deleteUser,
  updateUser,
  getJadwalToko,
  updateJadwalToko,
  getQrisToko,
  updateQrisToko,
  updateOrderOnlineSettings
};
