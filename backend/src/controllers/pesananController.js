const prisma = require('../config/db');
const upload = require('../middlewares/uploadMiddleware');

const createPesanan = async (req, res) => {
  try {
    const { namaPembeli, items, metodeBayar, nominalDiterima, catatan } = req.body;
    const userId = req.user.id; // from auth middleware

    if (!namaPembeli || !items || items.length === 0 || !metodeBayar) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    if (metodeBayar === 'tunai' && nominalDiterima == null) {
      return res.status(400).json({ message: 'Nominal diterima is required for tunai' });
    }

    // 1. Fetch all products in one single query to optimize database roundtrips (prevents N+1)
    const productIds = items.map(item => item.produkId);
    const dbProducts = await prisma.produk.findMany({
      where: {
        id: { in: productIds }
      }
    });

    const productMap = new Map(dbProducts.map(p => [p.id, p]));
    let totalHarga = 0;
    const detailPesananData = [];

    for (const item of items) {
      const produk = productMap.get(item.produkId);
      if (!produk) {
        return res.status(404).json({ message: `Produk dengan ID ${item.produkId} tidak ditemukan` });
      }
      if (produk.stok < item.jumlah) {
        return res.status(400).json({ message: `Stok tidak mencukupi untuk ${produk.namaProduk}` });
      }

      const subtotal = Number(produk.harga) * Number(item.jumlah);
      totalHarga += subtotal;

      detailPesananData.push({
        produkId: item.produkId,
        jumlah: Number(item.jumlah),
        subtotal
      });
    }

    // Hitung kembalian
    const numTotal = Number(totalHarga);
    const numNominal = metodeBayar === 'tunai' ? Number(nominalDiterima) : numTotal;
    
    if (metodeBayar === 'tunai' && numNominal < numTotal) {
        return res.status(400).json({ message: 'Nominal uang tidak mencukupi' });
    }
    const kembalian = numNominal - numTotal;

    // 2. Determine Nomor Antrian (Resets to 1 every day/24 hours based on local server time)
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const lastPesananToday = await prisma.pesanan.findFirst({
      where: {
        createdAt: {
          gte: startOfToday
        }
      },
      orderBy: { id: 'desc' }
    });
    const nomorAntrian = lastPesananToday ? lastPesananToday.nomorAntrian + 1 : 1;

    // 3. Prisma Transaction: Create Pesanan, Details, Pembayaran, and Update Stock
    const result = await prisma.$transaction(async (tx) => {
      // Create pesanan
      const newPesanan = await tx.pesanan.create({
        data: {
          nomorAntrian,
          namaPembeli,
          catatan: catatan ? String(catatan).trim() || null : null,
          userId,
          totalHarga: numTotal,
          statusPesanan: 'diproses',
          detailPesanan: {
            create: detailPesananData
          },
          pembayaran: {
            create: {
              metodeBayar,
              nominalDiterima: numNominal,
              kembalian,
              statusPembayaran: 'lunas'
            }
          }
        },
        include: {
          detailPesanan: true,
          pembayaran: true
        }
      });

      // Update stocks in parallel
      const updatePromises = detailPesananData.map(item => 
        tx.produk.update({
          where: { id: item.produkId },
          data: {
            stok: { decrement: item.jumlah }
          }
        })
      );
      
      await Promise.all(updatePromises);

      return newPesanan;
    }, {
      maxWait: 10000,
      timeout: 30000
    });

    res.status(201).json({
      message: 'Pesanan created successfully',
      pesanan: result
    });
  } catch (error) {
    console.error('Error in createPesanan:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const getAntrian = async (req, res) => {
  try {
    const antrian = await prisma.pesanan.findMany({
      where: {
        statusPesanan: 'diproses'
      },
      orderBy: {
        enteredAt: 'asc' // FIFO logic
      },
      include: {
        detailPesanan: {
            include: { produk: true }
        }
      }
    });

    res.status(200).json(antrian);
  } catch (error) {
    console.error('Error in getAntrian:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const selesaikanPesanan = async (req, res) => {
  try {
    const { id } = req.params;
    const pesananId = parseInt(id);

    const pesanan = await prisma.pesanan.findUnique({ where: { id: pesananId } });
    if (!pesanan) {
      return res.status(404).json({ message: 'Pesanan not found' });
    }

    if (pesanan.statusPesanan === 'selesai') {
      return res.status(400).json({ message: 'Pesanan is already completed' });
    }

    const updatedPesanan = await prisma.pesanan.update({
      where: { id: pesananId },
      data: {
        statusPesanan: 'selesai',
        completedAt: new Date()
      },
      include: {
        detailPesanan: {
          include: { produk: true }
        },
        pembayaran: true
      }
    });

    res.status(200).json({
      message: 'Pesanan marked as completed',
      pesanan: updatedPesanan
    });
  } catch (error) {
    console.error('Error in selesaikanPesanan:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const { getStoreOpenStatus } = require('../utils/storeSchedule');

const createPesananOnline = async (req, res) => {
  try {
    const openStatus = await getStoreOpenStatus();
    if (!openStatus.isStoreOpen) {
      if (openStatus.closedReason === 'manual') {
        return res.status(400).json({
          message: 'Maaf, Order Online sedang ditutup sementara oleh admin warung.'
        });
      }
      const infoJam = openStatus.autoJadwal
        ? ` (Buka pukul ${openStatus.jamBuka} - ${openStatus.jamTutup} WIB)`
        : '';
      return res.status(400).json({
        message: `Maaf, warung sedang tutup${infoJam}. Silakan pesan kembali saat jam buka.`
      });
    }

    const { namaPembeli, nomorHp, items, catatan, buktiTransferUrl } = req.body;

    if (!namaPembeli || !nomorHp || !items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Nama, nomor WhatsApp, dan menu pesanan wajib diisi' });
    }

    if (openStatus.wajibBuktiTransfer && !String(buktiTransferUrl || '').trim()) {
      return res.status(400).json({
        message: 'Wajib mengunggah screenshot bukti transfer QRIS terlebih dahulu'
      });
    }

    // Anti-spam: cegah spam/duplikasi order dari nomor HP yang sama dalam 30 detik terakhir
    const thirtySecondsAgo = new Date(Date.now() - 30 * 1000);
    const recentOrder = await prisma.pesanan.findFirst({
      where: {
        tipePesanan: 'online',
        nomorHp: String(nomorHp).trim(),
        statusPesanan: 'diproses',
        enteredAt: { gte: thirtySecondsAgo }
      },
      select: { id: true }
    });

    if (recentOrder) {
      return res.status(429).json({
        message: 'Pesanan Anda baru saja diterima. Tunggu sebentar sebelum membuat pesanan baru.'
      });
    }

    // 1. Fetch all products
    const productIds = items.map(item => item.produkId);
    const dbProducts = await prisma.produk.findMany({
      where: {
        id: { in: productIds },
        deactivatedAt: null
      }
    });

    const productMap = new Map(dbProducts.map(p => [p.id, p]));
    let totalHarga = 0;
    const detailPesananData = [];

    for (const item of items) {
      const produk = productMap.get(item.produkId);
      if (!produk) {
        return res.status(404).json({ message: `Produk dengan ID ${item.produkId} tidak ditemukan atau dinonaktifkan` });
      }
      if (produk.stok < item.jumlah) {
        return res.status(400).json({ message: `Stok tidak mencukupi untuk menu ${produk.namaProduk} (Sisa stok: ${produk.stok})` });
      }

      const subtotal = Number(produk.harga) * Number(item.jumlah);
      totalHarga += subtotal;

      detailPesananData.push({
        produkId: item.produkId,
        jumlah: Number(item.jumlah),
        subtotal
      });
    }

    // 2. Determine Nomor Antrian (Reset ke 1 tiap hari)
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const lastPesananToday = await prisma.pesanan.findFirst({
      where: {
        createdAt: {
          gte: startOfToday
        }
      },
      orderBy: { id: 'desc' }
    });
    const nomorAntrian = lastPesananToday ? lastPesananToday.nomorAntrian + 1 : 1;

    // 3. Prisma Transaction
    const result = await prisma.$transaction(async (tx) => {
      const newPesanan = await tx.pesanan.create({
        data: {
          nomorAntrian,
          namaPembeli,
          nomorHp: String(nomorHp).trim(),
          tipePesanan: 'online',
          catatan: catatan ? String(catatan).trim() || null : null,
          buktiTransferUrl: buktiTransferUrl ? String(buktiTransferUrl).trim() || null : null,
          totalHarga: Number(totalHarga),
          statusPesanan: 'diproses',
          detailPesanan: {
            create: detailPesananData
          },
          pembayaran: {
            create: {
              metodeBayar: 'qris',
              nominalDiterima: Number(totalHarga),
              kembalian: 0,
              statusPembayaran: 'lunas'
            }
          }
        },
        include: {
          detailPesanan: {
            include: { produk: true }
          },
          pembayaran: true
        }
      });

      // Potong stok produk
      const updatePromises = detailPesananData.map(item =>
        tx.produk.update({
          where: { id: item.produkId },
          data: {
            stok: { decrement: item.jumlah }
          }
        })
      );

      await Promise.all(updatePromises);
      return newPesanan;
    }, {
      maxWait: 10000,
      timeout: 30000
    });

    res.status(201).json({
      message: 'Pesanan online berhasil dibuat',
      pesanan: result
    });
  } catch (error) {
    console.error('Error in createPesananOnline:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const cekStatusPesanan = async (req, res) => {
  try {
    const { id } = req.params;
    const pesanan = await prisma.pesanan.findUnique({
      where: { id: parseInt(id) },
      select: {
        id: true,
        nomorAntrian: true,
        namaPembeli: true,
        tipePesanan: true,
        catatan: true,
        totalHarga: true,
        statusPesanan: true,
        enteredAt: true,
        completedAt: true,
        detailPesanan: {
          select: {
            jumlah: true,
            subtotal: true,
            produk: {
              select: {
                namaProduk: true,
                harga: true
              }
            }
          }
        },
        pembayaran: {
          select: {
            metodeBayar: true,
            statusPembayaran: true
          }
        }
      }
    });

    if (!pesanan) {
      return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
    }

    res.status(200).json(pesanan);
  } catch (error) {
    console.error('Error in cekStatusPesanan:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const uploadBuktiTransfer = (req, res) => {
  upload.uploadBukti.single('bukti')(req, res, (err) => {
    if (err) {
      console.error('Error uploading bukti transfer:', err);
      return res.status(400).json({
        uploaded: false,
        message: err.message || 'Gagal mengunggah bukti transfer'
      });
    }

    if (!req.file || !req.file.path) {
      return res.status(400).json({
        uploaded: false,
        message: 'File gambar bukti transfer tidak ditemukan'
      });
    }

    return res.status(200).json({
      uploaded: true,
      url: req.file.path
    });
  });
};

const batalkanPesanan = async (req, res) => {
  try {
    const { id } = req.params;
    const pesananId = parseInt(id);

    const pesanan = await prisma.pesanan.findUnique({
      where: { id: pesananId },
      include: { detailPesanan: true }
    });

    if (!pesanan) {
      return res.status(404).json({ message: 'Pesanan tidak ditemukan' });
    }

    if (pesanan.statusPesanan === 'selesai' && req.user?.role !== 'super_admin') {
      return res.status(403).json({ message: 'Hanya Super Admin yang dapat membatalkan pesanan yang sudah selesai' });
    }

    await prisma.$transaction(async (tx) => {
      // Kembalikan stok produk
      for (const detail of pesanan.detailPesanan) {
        await tx.produk.update({
          where: { id: detail.produkId },
          data: {
            stok: { increment: detail.jumlah }
          }
        });
      }

      await tx.pembayaran.deleteMany({ where: { pesananId } });
      await tx.detailPesanan.deleteMany({ where: { pesananId } });
      await tx.pesanan.delete({ where: { id: pesananId } });
    });

    res.status(200).json({
      message: `Pesanan #${pesanan.nomorAntrian} (${pesanan.namaPembeli}) dibatalkan dan stok dikembalikan.`
    });
  } catch (error) {
    console.error('Error in batalkanPesanan:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

const getRekapHarian = async (req, res) => {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const orders = await prisma.pesanan.findMany({
      where: {
        enteredAt: { gte: startOfToday },
        statusPesanan: { not: 'dibatalkan' }
      },
      include: {
        pembayaran: true,
        user: { select: { id: true, nama: true } }
      }
    });

    const summary = {
      tanggal: startOfToday.toISOString(),
      totalTransaksi: orders.length,
      totalPendapatan: 0,
      tunai: { count: 0, total: 0 },
      qris: { count: 0, total: 0 },
      kasirPos: { count: 0, total: 0 },
      orderOnline: { count: 0, total: 0 },
      kasirSaya: { count: 0, tunaiTotal: 0, qrisTotal: 0, total: 0 }
    };

    for (const order of orders) {
      const nominal = Number(order.totalHarga) || 0;
      const metode = order.pembayaran?.metodeBayar;

      summary.totalPendapatan += nominal;

      if (metode === 'tunai') {
        summary.tunai.count += 1;
        summary.tunai.total += nominal;
      } else if (metode === 'qris') {
        summary.qris.count += 1;
        summary.qris.total += nominal;
      }

      if (order.tipePesanan === 'online') {
        summary.orderOnline.count += 1;
        summary.orderOnline.total += nominal;
      } else {
        summary.kasirPos.count += 1;
        summary.kasirPos.total += nominal;
      }

      if (req.user?.id && order.userId === req.user.id) {
        summary.kasirSaya.count += 1;
        summary.kasirSaya.total += nominal;
        if (metode === 'tunai') summary.kasirSaya.tunaiTotal += nominal;
        if (metode === 'qris') summary.kasirSaya.qrisTotal += nominal;
      }
    }

    res.status(200).json(summary);
  } catch (error) {
    console.error('Error in getRekapHarian:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
};

module.exports = {
  createPesanan,
  getAntrian,
  selesaikanPesanan,
  batalkanPesanan,
  createPesananOnline,
  cekStatusPesanan,
  uploadBuktiTransfer,
  getRekapHarian
};
