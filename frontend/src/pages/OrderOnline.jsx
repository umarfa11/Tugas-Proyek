import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Search, ShoppingCart, Plus, Minus, Trash2, User, UserCircle2,
  Soup, ArrowRight, CheckCircle2,
  Utensils, Coffee, CakeSlice, MoreHorizontal, ChefHat,
  Phone, Sparkles, Clock, AlertCircle, MessageCircle,
  Upload, Image as ImageIcon, Share2, X, Copy, Check, LogOut, RefreshCw, Store
} from 'lucide-react';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import ThemeToggle from '../components/ThemeToggle';
import api from '../services/api';

const ADMIN_WA_DISPLAY = '085232971811';
const ADMIN_WA_NUMBER = '6285232971811';

const OrderOnline = () => {
  const navigate = useNavigate();
  // Products
  const [produkList, setProdukList] = useState([]);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('Semua');
  const [isLoadingProduk, setIsLoadingProduk] = useState(true);

  // Customer Identity (Simple Login via localStorage)
  const [customerName, setCustomerName] = useState(() => localStorage.getItem('bakso_customer_name') || '');
  const [customerPhone, setCustomerPhone] = useState(() => localStorage.getItem('bakso_customer_phone') || '');
  const [isIdentityModalOpen, setIsIdentityModalOpen] = useState(false);
  const [tempName, setTempName] = useState('');
  const [tempPhone, setTempPhone] = useState('');
  const [identityError, setIdentityError] = useState('');

  // Cart
  const [cart, setCart] = useState(() => {
    const saved = localStorage.getItem('bakso_online_cart');
    return saved ? JSON.parse(saved) : [];
  });
  const [catatan, setCatatan] = useState(() => localStorage.getItem('bakso_online_catatan') || '');

  // Mobile Drawer
  const [isCartMobileOpen, setIsCartMobileOpen] = useState(false);

  // Payment (QRIS Statis) & Bukti Transfer
  const [qrisImage, setQrisImage] = useState(null);
  const [storeWaDisplay, setStoreWaDisplay] = useState(ADMIN_WA_DISPLAY);
  const [storeWaNumber, setStoreWaNumber] = useState(ADMIN_WA_NUMBER);
  const [storeStatus, setStoreStatus] = useState({
    isStoreOpen: true,
    orderOnlineOpen: true,
    wajibBuktiTransfer: false,
    closedReason: null,
    autoJadwal: false,
    jamBuka: '08:00',
    jamTutup: '21:00'
  });
  const [trackedOrder, setTrackedOrder] = useState(null);
  const [isTrackModalOpen, setIsTrackModalOpen] = useState(false);
  const [isTrackingLoading, setIsTrackingLoading] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [buktiFile, setBuktiFile] = useState(null);
  const [buktiPreview, setBuktiPreview] = useState(null);
  const [buktiUrl, setBuktiUrl] = useState('');
  const [isUploadingBukti, setIsUploadingBukti] = useState(false);
  const [copiedAdminWa, setCopiedAdminWa] = useState(false);
  const buktiInputRef = useRef(null);

  // Success Order Ticket
  const [successOrder, setSuccessOrder] = useState(null);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);

  // Fetch Products (silent = true untuk polling realtime tanpa flicker loading)
  const fetchProduk = async (silent = false) => {
    if (!silent) setIsLoadingProduk(true);
    try {
      const res = await api.get('/produk');
      const data = Array.isArray(res.data) ? res.data : [];
      setProdukList(data);
      // Sinkronkan stok & harga item di keranjang dengan data terbaru
      setCart(prev =>
        prev
          .map(item => {
            const fresh = data.find(p => p.id === item.produkId);
            if (!fresh || Number(fresh.stok) <= 0) return null;
            const cappedQty = Math.min(item.jumlah, Number(fresh.stok));
            return {
              ...item,
              namaProduk: fresh.namaProduk,
              harga: Number(fresh.harga),
              stok: fresh.stok,
              gambar: fresh.gambar,
              jumlah: cappedQty,
              subtotal: cappedQty * Number(fresh.harga)
            };
          })
          .filter(Boolean)
      );
    } catch (err) {
      console.error('Error fetching produk:', err);
    } finally {
      if (!silent) setIsLoadingProduk(false);
    }
  };

  const fetchStoreConfig = () => {
    api.get('/auth/qris')
      .then((res) => {
        setQrisImage(res.data?.qrisImage || null);
        setStoreStatus({
          isStoreOpen: res.data?.isStoreOpen !== false,
          orderOnlineOpen: res.data?.orderOnlineOpen !== false,
          wajibBuktiTransfer: Boolean(res.data?.wajibBuktiTransfer),
          closedReason: res.data?.closedReason || null,
          autoJadwal: Boolean(res.data?.autoJadwal),
          jamBuka: res.data?.jamBuka || '08:00',
          jamTutup: res.data?.jamTutup || '21:00'
        });
        const rawWa = res.data?.noWaToko;
        if (rawWa) {
          setStoreWaDisplay(rawWa);
          let clean = String(rawWa).replace(/\D/g, '');
          if (clean.startsWith('0')) clean = '62' + clean.slice(1);
          else if (clean.startsWith('8')) clean = '62' + clean;
          if (clean) setStoreWaNumber(clean);
        }
      })
      .catch(() => {});
  };

  const dismissTrackedOrder = () => {
    localStorage.removeItem('bakso_online_last_order_id');
    setTrackedOrder(null);
    setIsTrackModalOpen(false);
  };

  const fetchTrackedOrder = async (orderId, silent = false) => {
    if (!orderId) return;
    if (!silent) setIsTrackingLoading(true);
    try {
      const res = await api.get(`/pesanan/status/${orderId}`);
      const orderData = res.data;

      // Hilangkan otomatis jika sudah selesai & lewat 2 menit (sudah diambil pembeli)
      if (orderData?.statusPesanan === 'selesai') {
        const selesaiAt = new Date(orderData.completedAt || orderData.enteredAt || 0).getTime();
        if (selesaiAt && Date.now() - selesaiAt > 2 * 60 * 1000) {
          dismissTrackedOrder();
          return;
        }
      }

      setTrackedOrder(orderData);
    } catch (err) {
      if (err.response?.status === 404) {
        dismissTrackedOrder();
      }
    } finally {
      if (!silent) setIsTrackingLoading(false);
    }
  };

  useEffect(() => {
    fetchProduk();
    fetchStoreConfig();

    const savedOrderId = localStorage.getItem('bakso_online_last_order_id');
    if (savedOrderId) {
      fetchTrackedOrder(savedOrderId, true);
    }

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchProduk(true);
        fetchStoreConfig();
        const activeId = localStorage.getItem('bakso_online_last_order_id');
        if (activeId) fetchTrackedOrder(activeId, true);
      }
    }, 8000);

    const handleFocus = () => {
      fetchProduk(true);
      fetchStoreConfig();
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  // Persist cart
  useEffect(() => {
    localStorage.setItem('bakso_online_cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem('bakso_online_catatan', catatan);
  }, [catatan]);

  // Formatters
  const formatRupiah = (num) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(num);

  const totalHarga = cart.reduce((sum, item) => sum + item.subtotal, 0);
  const totalItemCount = cart.reduce((sum, item) => sum + item.jumlah, 0);

  // Cart Handlers
  const addToCart = (produk) => {
    if (produk.stok <= 0) return;

    setCart(prev => {
      const existing = prev.find(item => item.produkId === produk.id);
      if (existing) {
        if (existing.jumlah >= produk.stok) return prev;
        return prev.map(item =>
          item.produkId === produk.id
            ? { ...item, jumlah: item.jumlah + 1, subtotal: (item.jumlah + 1) * Number(produk.harga) }
            : item
        );
      }
      return [...prev, {
        produkId: produk.id,
        namaProduk: produk.namaProduk,
        harga: Number(produk.harga),
        jumlah: 1,
        subtotal: Number(produk.harga),
        stok: produk.stok,
        gambar: produk.gambar
      }];
    });
  };

  const updateQty = (produkId, delta) => {
    setCart(prev =>
      prev.map(item => {
        if (item.produkId === produkId) {
          const newQty = item.jumlah + delta;
          if (newQty <= 0) return null;
          if (newQty > item.stok) return item;
          return { ...item, jumlah: newQty, subtotal: newQty * item.harga };
        }
        return item;
      }).filter(Boolean)
    );
  };

  const removeFromCart = (produkId) => {
    setCart(prev => prev.filter(item => item.produkId !== produkId));
  };

  // Filtered Products
  const filteredProduk = produkList
    .filter(p => {
      const matchSearch = p.namaProduk.toLowerCase().includes(search.toLowerCase());
      const matchCategory = activeCategory === 'Semua' || p.kategori === activeCategory;
      return matchSearch && matchCategory;
    })
    .sort((a, b) => a.namaProduk.localeCompare(b.namaProduk, 'id', { sensitivity: 'base' }));

  // Category Meta
  const getCategoryMeta = (cat) => {
    switch (cat) {
      case 'Makanan': return { icon: Utensils, color: 'text-primary' };
      case 'Minuman': return { icon: Coffee, color: 'text-secondary' };
      case 'Dessert': return { icon: CakeSlice, color: 'text-primary' };
      case 'Lainnya': return { icon: MoreHorizontal, color: 'text-secondary' };
      default: return { icon: Soup, color: 'text-dark' };
    }
  };

  // Identity Form
  const handleOpenIdentityModal = () => {
    setTempName(customerName);
    setTempPhone(customerPhone);
    setIdentityError('');
    setIsIdentityModalOpen(true);
  };

  const handleSaveIdentity = (e) => {
    e.preventDefault();
    if (!tempName.trim()) {
      setIdentityError('Mohon isi nama lengkap Anda');
      return;
    }
    const cleanPhone = tempPhone.replace(/\D/g, '');
    if (!cleanPhone || cleanPhone.length < 9) {
      setIdentityError('Mohon isi nomor WhatsApp yang valid (minimal 9 digit)');
      return;
    }

    setCustomerName(tempName.trim());
    setCustomerPhone(tempPhone.trim());
    localStorage.setItem('bakso_customer_name', tempName.trim());
    localStorage.setItem('bakso_customer_phone', tempPhone.trim());
    setIsIdentityModalOpen(false);
  };

  // Upload bukti transfer ke backend (Cloudinary) secara aman
  const uploadBuktiFileToServer = async (file) => {
    if (!file) return { url: '', error: '' };
    setIsUploadingBukti(true);
    try {
      const formData = new FormData();
      formData.append('bukti', file);
      const res = await api.post('/pesanan/upload-bukti', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (res.data?.url) {
        setBuktiUrl(res.data.url);
        return { url: res.data.url, error: '' };
      }
      return { url: '', error: 'Server tidak mengembalikan URL gambar bukti transfer.' };
    } catch (err) {
      const msg = err.response?.data?.message || err?.message || 'Gagal mengunggah bukti transfer ke server.';
      console.warn('Upload bukti transfer ke server gagal:', msg);
      return { url: '', error: msg };
    } finally {
      setIsUploadingBukti(false);
    }
  };

  const handleSelectBuktiFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setPaymentError('Ukuran gambar bukti transfer maksimal 5MB');
      e.target.value = '';
      return;
    }

    if (buktiPreview) URL.revokeObjectURL(buktiPreview);
    const preview = URL.createObjectURL(file);
    setBuktiFile(file);
    setBuktiPreview(preview);
    setBuktiUrl('');
    setPaymentError('');
    e.target.value = '';

    // Jika dipilih di layar sukses setelah bayar, langsung unggah agar link siap dibagikan ke WA
    if (isSuccessModalOpen && successOrder) {
      const { url: uploadedUrl } = await uploadBuktiFileToServer(file);
      if (uploadedUrl) {
        setSuccessOrder((prev) => (prev ? { ...prev, buktiTransferUrl: uploadedUrl } : prev));
      }
    }
  };

  const handleClearBuktiFile = () => {
    if (buktiPreview) URL.revokeObjectURL(buktiPreview);
    setBuktiFile(null);
    setBuktiPreview(null);
    setBuktiUrl('');
  };

  const handleCloseSuccessModal = () => {
    setIsSuccessModalOpen(false);
    setSuccessOrder(null);
    handleClearBuktiFile();
  };

  // Checkout flow
  const handleProceedToPayment = () => {
    if (cart.length === 0 || !storeStatus.isStoreOpen) return;
    if (!customerName || !customerPhone) {
      handleOpenIdentityModal();
      return;
    }
    setPaymentError('');
    setIsPaymentOpen(true);
  };

  const handleSubmitOrder = async () => {
    if (cart.length === 0) return;
    if (!customerName || !customerPhone) {
      setIsPaymentOpen(false);
      handleOpenIdentityModal();
      return;
    }

    if (storeStatus.wajibBuktiTransfer && !buktiFile && !buktiUrl) {
      setPaymentError('Wajib mengunggah screenshot bukti transfer QRIS terlebih dahulu.');
      return;
    }

    setIsSubmitting(true);
    setPaymentError('');

    try {
      // Jika pelanggan melampirkan screenshot bukti transfer, unggah dulu untuk disematkan di pesan WA & antrian
      let uploadedBuktiUrl = buktiUrl;
      if (buktiFile && !uploadedBuktiUrl) {
        const uploadRes = await uploadBuktiFileToServer(buktiFile);
        uploadedBuktiUrl = uploadRes.url;
        if (storeStatus.wajibBuktiTransfer && !uploadedBuktiUrl) {
          setPaymentError(uploadRes.error || 'Gagal mengunggah bukti transfer. Silakan coba lagi.');
          setIsSubmitting(false);
          return;
        }
      }

      const payload = {
        namaPembeli: customerName,
        nomorHp: customerPhone,
        catatan: catatan.trim() || undefined,
        buktiTransferUrl: uploadedBuktiUrl || undefined,
        items: cart.map(item => ({ produkId: item.produkId, jumlah: item.jumlah }))
      };

      const res = await api.post('/pesanan/online', payload);
      
      const createdOrder = {
        ...res.data.pesanan,
        buktiTransferUrl: uploadedBuktiUrl || ''
      };
      setSuccessOrder(createdOrder);
      setTrackedOrder(createdOrder);
      if (createdOrder?.id) {
        localStorage.setItem('bakso_online_last_order_id', String(createdOrder.id));
      }
      setIsPaymentOpen(false);
      setIsSuccessModalOpen(true);
      
      // Clear cart
      setCart([]);
      setCatatan('');
      localStorage.removeItem('bakso_online_cart');
      localStorage.removeItem('bakso_online_catatan');

      // Refresh products for latest stock
      fetchProduk();
    } catch (err) {
      console.error('Error submitting online order:', err);
      setPaymentError(err.response?.data?.message || 'Gagal memproses pesanan online');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Susun teks pesan bukti transfer untuk WhatsApp Admin (085232971811)
  const buildBuktiTransferMessage = (order) => {
    const waktu = new Date(order.createdAt || order.enteredAt || Date.now()).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const itemsText =
      order.detailPesanan
        ?.map((item) => `• ${item.produk?.namaProduk || 'Menu'} x${item.jumlah} (${formatRupiah(item.subtotal)})`)
        .join('\n') || '-';

    const buktiLink = order.buktiTransferUrl || buktiUrl;
    const buktiSection = buktiLink
      ? `*Link Screenshot Bukti Transfer:*\n${buktiLink}\n\n`
      : `Berikut saya lampirkan foto/screenshot bukti transfer pembayarannya.\n\n`;

    return (
      `Halo Admin *BAKSOKU*! 👋\n\n` +
      `Saya sudah selesai membayar *Order Online (QRIS)* berikut:\n\n` +
      `*No. Antrean:* #${order.nomorAntrian}\n` +
      `*Nama Pemesan:* ${order.namaPembeli}\n` +
      `*No. WA Pemesan:* ${order.nomorHp || customerPhone || '-'}\n` +
      `*Waktu Pesan:* ${waktu}\n\n` +
      `*Rincian Pesanan:*\n${itemsText}\n\n` +
      (order.catatan ? `*Catatan:* ${order.catatan}\n\n` : '') +
      `*Total Bayar:* ${formatRupiah(order.totalHarga)} (QRIS)\n\n` +
      buktiSection +
      `Mohon dikonfirmasi ya Kak. Terima kasih! 🙏`
    );
  };

  // Share bukti transfer langsung ke WhatsApp Admin (085232971811)
  const handleShareBuktiTransferWA = (order) => {
    if (!order) return;
    const pesan = buildBuktiTransferMessage(order);
    const waUrl = `https://api.whatsapp.com/send?phone=${storeWaNumber}&text=${encodeURIComponent(pesan)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  // Share file gambar screenshot langsung lewat menu Share HP (Android/iOS Web Share API)
  const canShareScreenshotFile =
    Boolean(buktiFile) &&
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [buktiFile] });

  const handleNativeShareScreenshot = async (order) => {
    if (!order || !buktiFile || !navigator.share) return;
    try {
      await navigator.share({
        title: `Bukti Transfer Antrean #${order.nomorAntrian}`,
        text: buildBuktiTransferMessage(order),
        files: [buktiFile],
      });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        handleShareBuktiTransferWA(order);
      }
    }
  };

  const handleCopyAdminWa = async () => {
    try {
      await navigator.clipboard.writeText(ADMIN_WA_DISPLAY);
      setCopiedAdminWa(true);
      setTimeout(() => setCopiedAdminWa(false), 2000);
    } catch {
      // Abaikan jika browser membatasi clipboard
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('bakso_customer_name');
    localStorage.removeItem('bakso_customer_phone');
    setCustomerName('');
    setCustomerPhone('');
    setCart([]);
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-dark flex flex-col font-sans pb-28 lg:pb-8">
      {/* ===== Header Bar (Opsi 1: Baris Atas Brand, Baris Bawah 4 Tombol Simetris) ===== */}
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-gray-100 dark:border-slate-800 sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {/* Baris 1: Logo & Nama Brand BAKSOKU */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-primary to-rose-500 flex items-center justify-center text-white shadow-xs shrink-0">
              <ChefHat size={22} />
            </div>
            <div className="min-w-0 flex flex-col justify-center">
              <h1 className="font-extrabold text-dark text-base sm:text-lg tracking-tight leading-tight">
                BAKSOKU
              </h1>
              <span className={`text-xs font-bold flex items-center gap-1.5 mt-0.5 ${storeStatus.isStoreOpen ? 'text-primary' : 'text-rose-500'}`}>
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${storeStatus.isStoreOpen ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`}></span>
                {storeStatus.isStoreOpen ? 'Buka • Order Online' : 'Warung Sedang Tutup'}
              </span>
            </div>
          </div>

          {/* Baris 2 (Mobile): 4 Tombol Sejajar Rata (grid-cols-4) | Desktop: Sejajar di Kanan */}
          <div className="grid grid-cols-4 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
            {/* 1. Keranjang */}
            <button
              onClick={() => setIsCartMobileOpen(true)}
              className="lg:hidden h-10 w-full sm:w-10 rounded-xl bg-gray-50 dark:bg-slate-800 hover:bg-gray-100 dark:hover:bg-slate-700 border border-gray-200 dark:border-slate-700 text-dark flex items-center justify-center relative transition-all cursor-pointer shadow-2xs"
              aria-label="Buka Keranjang"
              title="Keranjang Pesanan"
            >
              <ShoppingCart size={18} />
              {totalItemCount > 0 && (
                <span className="absolute -top-1.5 -right-1 min-w-[18px] h-[18px] px-1 bg-primary text-white text-[10px] font-black rounded-full flex items-center justify-center shadow-xs">
                  {totalItemCount}
                </span>
              )}
            </button>

            {/* Placeholder pada lg agar grid/flex tetap rapi, tombol keranjang hanya di < lg */}
            {/* 2. Profil / Data Pemesan */}
            {customerName ? (
              <button
                onClick={handleOpenIdentityModal}
                className="h-10 w-full sm:w-auto sm:px-3 bg-gray-50 dark:bg-slate-800 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-xl border border-gray-200 dark:border-slate-700 flex items-center justify-center gap-2 text-xs font-bold text-dark transition-all cursor-pointer shadow-2xs"
                title={`Pemesan: ${customerName} (klik untuk ubah)`}
              >
                <div className="w-6 h-6 rounded-full bg-primary/15 text-primary flex items-center justify-center font-black text-xs shrink-0">
                  {customerName.charAt(0).toUpperCase()}
                </div>
                <span className="hidden sm:inline max-w-[120px] truncate text-xs">
                  {customerName}
                </span>
              </button>
            ) : (
              <button
                onClick={handleOpenIdentityModal}
                className="h-10 w-full sm:w-10 rounded-xl bg-primary/10 hover:bg-primary text-primary hover:text-white border border-primary/20 flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                title="Isi Data Pemesan"
                aria-label="Isi Data Pemesan"
              >
                <UserCircle2 size={20} />
              </button>
            )}

            {/* 3. Tombol Tema (Dropdown Ikon) */}
            <ThemeToggle variant="compact" className="w-full sm:w-auto" />

            {/* 4. Tombol Keluar (Ikon Pintu Keluar) */}
            <button
              type="button"
              onClick={handleLogout}
              className="h-10 w-full sm:w-10 rounded-xl text-red-500 bg-gray-50 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-500/10 border border-gray-200 dark:border-slate-700 hover:border-red-200 dark:hover:border-red-500/20 flex items-center justify-center transition-all cursor-pointer shadow-2xs"
              title="Keluar ke Halaman Awal"
              aria-label="Keluar"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>

      {/* ===== Main Container ===== */}
      <main className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 flex-1 w-full">
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          
          {/* ===== Left: Menu Catalog ===== */}
          <div className="flex-1 w-full min-w-0">
            {/* Banner Promo / Sambutan (Compact on Mobile) */}
            <div className="bg-gradient-to-r from-dark via-slate-800 to-dark text-white rounded-2xl sm:rounded-3xl p-4 sm:p-7 mb-4 sm:mb-6 relative overflow-hidden shadow-md">
              <div className="absolute right-0 top-0 w-48 h-48 sm:w-64 sm:h-64 bg-primary/20 rounded-full blur-3xl pointer-events-none" />
              <div className="relative z-10 max-w-lg">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-full bg-white/10 text-rose-300 text-[10px] sm:text-xs font-bold mb-2 border border-white/10">
                  <Sparkles size={12} /> Pesan Cepat & Praktis
                </div>
                <h2 className="text-lg sm:text-2xl font-black tracking-tight leading-snug mb-1">
                  Nikmati Bakso Hangat Favoritmu 🍜
                </h2>
                <p className="text-xs sm:text-sm text-gray-300 leading-relaxed line-clamp-2 sm:line-clamp-none">
                  Pilih menu, bayar via QRIS, dan notifikasi WhatsApp akan dikirim saat pesanan siap diambil.
                </p>
              </div>
            </div>

            {/* Status Warung Tutup Banner */}
            {!storeStatus.isStoreOpen && (
              <div className="mb-4 sm:mb-6 p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 flex items-start gap-3">
                <div className="p-2 rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 shrink-0">
                  <Store size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-rose-700 dark:text-rose-300">
                    Warung Sedang Tutup
                  </h3>
                  <p className="text-xs text-rose-600/90 dark:text-rose-200/80 mt-0.5 leading-relaxed">
                    {storeStatus.closedReason === 'manual'
                      ? 'Order Online sedang ditutup sementara oleh admin warung. Silakan coba lagi beberapa saat lagi.'
                      : (
                        <>
                          Pemesanan online sementara tidak dapat dilakukan.
                          {storeStatus.autoJadwal
                            ? ` Jam buka warung: ${storeStatus.jamBuka} - ${storeStatus.jamTutup} WIB.`
                            : ' Silakan kembali lagi saat warung sudah buka.'}
                        </>
                      )}
                  </p>
                </div>
              </div>
            )}

            {/* Lacak Status Pesanan Terakhir */}
            {trackedOrder && (
              <div
                onClick={() => {
                  setIsTrackModalOpen(true);
                  fetchTrackedOrder(trackedOrder.id);
                }}
                className="mb-4 sm:mb-6 p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-primary/25 shadow-xs flex items-center justify-between gap-3 cursor-pointer hover:border-primary/50 transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary font-black text-sm flex items-center justify-center shrink-0">
                    #{trackedOrder.nomorAntrian}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-dark truncate">
                      Pesanan Anda ({trackedOrder.namaPembeli})
                    </p>
                    <p className="text-[11px] font-semibold mt-0.5 flex items-center gap-1.5">
                      {trackedOrder.statusPesanan === 'selesai' ? (
                        <span className="text-emerald-600 dark:text-emerald-400">● Selesai &amp; Siap Diambil!</span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">● Sedang Diproses di Dapur</span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] font-bold text-primary px-2.5 py-1 rounded-lg bg-primary/10">
                    Lacak
                  </span>
                  {trackedOrder.statusPesanan === 'selesai' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        dismissTrackedOrder();
                      }}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-dark hover:bg-gray-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      title="Tutup notifikasi (sudah diambil)"
                      aria-label="Tutup notifikasi pesanan"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Search & Category Filter */}
            <div className="mb-4 sm:mb-6 space-y-3">
              <div className="w-full">
                <Input 
                  icon={Search} 
                  placeholder="Cari menu bakso & minuman..." 
                  value={search} 
                  onChange={(e) => setSearch(e.target.value)} 
                />
              </div>

              {/* Categories Chips */}
              <div className="flex gap-2 overflow-x-auto scrollbar-hide py-1">
                {['Semua', 'Makanan', 'Minuman', 'Lainnya'].map((cat) => {
                  const meta = getCategoryMeta(cat);
                  const Icon = cat === 'Semua' ? Soup : meta.icon;
                  const isActive = activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      onClick={() => setActiveCategory(cat)}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all duration-200 cursor-pointer ${
                        isActive
                          ? 'bg-gradient-to-r from-primary to-rose-400 text-white shadow-sm shadow-primary/20'
                          : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-200'
                      }`}
                    >
                      <Icon size={14} className={isActive ? 'text-white' : meta.color} />
                      <span>{cat}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Product Cards Grid */}
            {isLoadingProduk ? (
              <div className="flex flex-col items-center justify-center h-56 bg-white rounded-2xl border border-gray-100">
                <div className="w-8 h-8 border-3 border-primary/30 border-t-primary rounded-full animate-spin mb-2.5" />
                <p className="text-gray-400 text-xs font-medium">Memuat menu ketersediaan...</p>
              </div>
            ) : filteredProduk.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-56 bg-white rounded-2xl border border-dashed border-gray-200 text-gray-400">
                <Soup size={40} className="text-gray-300 mb-2" />
                <p className="font-bold text-sm text-gray-600">Menu tidak ditemukan</p>
                <p className="text-xs text-gray-400">Coba cari dengan kata kunci lain</p>
              </div>
            ) : (() => {
              const renderOnlineCard = (produk) => {
                const isOutOfStock = Number(produk.stok) <= 0;
                const itemInCart = cart.find(c => c.produkId === produk.id);

                return (
                  <button
                    type="button"
                    key={produk.id}
                    onClick={() => !isOutOfStock && addToCart(produk)}
                    disabled={isOutOfStock}
                    className={`relative text-left bg-white rounded-2xl border transition-all duration-200 overflow-hidden flex flex-col group ${
                      isOutOfStock
                        ? 'opacity-60 border-gray-100 cursor-not-allowed grayscale'
                        : 'border-gray-100 hover:border-primary/30 hover:shadow-md hover:-translate-y-0.5 cursor-pointer active:scale-[0.99]'
                    }`}
                  >
                    {/* Quantity Badge when in Cart */}
                    {itemInCart && (
                      <div className="absolute top-2.5 right-2.5 w-7 h-7 bg-dark text-white text-xs font-black rounded-full flex items-center justify-center shadow-md ring-2 ring-white animate-fade-in z-20">
                        {itemInCart.jumlah}
                      </div>
                    )}

                    {/* Product Image */}
                    <div className="relative aspect-4/3 w-full bg-gray-50 overflow-hidden">
                      {produk.gambar ? (
                        <img
                          src={produk.gambar.startsWith('http') ? produk.gambar : `/uploads/${produk.gambar}`}
                          alt={produk.namaProduk}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-300 bg-gradient-to-tr from-rose-50/40 via-slate-50 to-orange-50/40 dark:from-slate-800 dark:via-slate-800/80 dark:to-slate-900 p-2">
                          <div className={`w-12 h-12 rounded-2xl bg-white shadow-xs flex items-center justify-center border ${
                            produk.kategori === 'Minuman'
                              ? 'text-secondary border-teal-100/60 dark:border-slate-700'
                              : 'text-primary/70 border-rose-100/50 dark:border-slate-700'
                          }`}>
                            {produk.kategori === 'Minuman' ? <Coffee size={26} /> : <Soup size={26} />}
                          </div>
                        </div>
                      )}

                      {/* Stock Badge */}
                      <div className="absolute top-2.5 left-2.5 z-10">
                        {isOutOfStock ? (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-gray-900/80 backdrop-blur-xs text-white">
                            Habis
                          </span>
                        ) : (
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold backdrop-blur-xs ${
                            produk.stok <= 5
                              ? 'bg-amber-500/90 text-white'
                              : 'bg-emerald-500/90 text-white'
                          }`}>
                            Sisa {produk.stok}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Content */}
                    <div className="p-3.5 flex flex-col flex-1 w-full">
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-0.5">
                        {produk.kategori || 'Makanan'}
                      </span>
                      <h3 className="font-bold text-dark text-sm sm:text-base leading-snug line-clamp-2 group-hover:text-primary transition-colors mb-2">
                        {produk.namaProduk}
                      </h3>

                      <div className="mt-auto pt-2 flex items-center justify-between">
                        <span className="font-black text-dark text-sm sm:text-base">
                          {formatRupiah(produk.harga)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              };

              if (activeCategory === 'Semua') {
                const categoryOrder = ['Makanan', 'Minuman', 'Lainnya'];
                return (
                  <div className="space-y-6">
                    {categoryOrder.map((cat) => {
                      const items = filteredProduk.filter(p => (p.kategori || 'Makanan') === cat);
                      if (items.length === 0) return null;
                      const meta = getCategoryMeta(cat);
                      const CatIcon = meta.icon;

                      return (
                        <section key={cat}>
                          <div className="flex items-center gap-2 mb-3">
                            <div className={`w-7 h-7 rounded-xl flex items-center justify-center ${
                              cat === 'Minuman' ? 'bg-secondary/15 text-secondary' : 'bg-primary/15 text-primary'
                            }`}>
                              <CatIcon size={15} />
                            </div>
                            <h2 className="text-sm sm:text-base font-extrabold text-dark tracking-tight">{cat}</h2>
                            <span className="text-[11px] font-bold text-gray-400 bg-gray-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                              {items.length}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-3 gap-3 sm:gap-4">
                            {items.map(renderOnlineCard)}
                          </div>
                        </section>
                      );
                    })}
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-3 gap-3 sm:gap-4">
                  {filteredProduk.map(renderOnlineCard)}
                </div>
              );
            })()}
          </div>

          {/* ===== Right: Cart Sidebar (Desktop) ===== */}
          <div className="hidden lg:block w-96 bg-white rounded-3xl border border-gray-100 shadow-sm sticky top-20 overflow-hidden flex flex-col max-h-[calc(100vh-6.5rem)]">
            {/* Header */}
            <div className="p-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingCart size={18} className="text-primary" />
                <h3 className="font-extrabold text-dark text-sm">Keranjang Pesanan</h3>
              </div>
              {cart.length > 0 && (
                <button 
                  onClick={() => setCart([])}
                  className="text-xs font-bold text-gray-400 hover:text-red-500 transition-colors cursor-pointer"
                >
                  Kosongkan
                </button>
              )}
            </div>

            {/* Cart Items */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {cart.length === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center text-gray-300 text-center">
                  <div className="w-14 h-14 rounded-full bg-gray-50 flex items-center justify-center mb-2.5">
                    <ShoppingCart size={24} className="text-gray-300" />
                  </div>
                  <p className="font-bold text-gray-600 text-sm">Keranjang masih kosong</p>
                  <p className="text-xs text-gray-400 mt-1 max-w-[200px]">
                    Pilih menu bakso favorit Anda untuk memesan secara online
                  </p>
                </div>
              ) : (
                cart.map((item) => (
                  <div key={item.produkId} className="p-3 bg-gray-50/70 dark:bg-slate-800/80 rounded-2xl border border-gray-100 dark:border-slate-700 flex items-center gap-2.5">
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-dark text-xs truncate">{item.namaProduk}</h4>
                      <p className="text-xs font-semibold text-primary">{formatRupiah(item.harga)}</p>
                    </div>

                    <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-gray-200">
                      <button 
                        onClick={() => updateQty(item.produkId, -1)}
                        className="w-6 h-6 rounded-lg bg-gray-50 text-dark flex items-center justify-center hover:bg-gray-100 cursor-pointer"
                      >
                        <Minus size={11} />
                      </button>
                      <span className="w-4 text-center text-xs font-bold text-dark">{item.jumlah}</span>
                      <button 
                        disabled={item.jumlah >= item.stok}
                        onClick={() => updateQty(item.produkId, 1)}
                        className="w-6 h-6 rounded-lg bg-primary text-white flex items-center justify-center hover:bg-primary/90 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus size={11} />
                      </button>
                    </div>

                    <button 
                      onClick={() => removeFromCart(item.produkId)}
                      className="text-gray-300 hover:text-red-500 p-1 transition-colors cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Footer Summary */}
            <div className="p-4 border-t border-gray-100 bg-white">
              {/* Customer Info Reminder */}
              <div className="mb-3.5 p-3 bg-rose-50/50 dark:bg-rose-500/10 rounded-2xl border border-rose-100/60 dark:border-rose-500/20 flex items-center justify-between text-xs">
                <div>
                  <span className="text-[10px] text-gray-400 block font-medium">Pemesan:</span>
                  <span className="font-bold text-dark">{customerName || 'Belum diisi'}</span>
                </div>
                <button 
                  onClick={handleOpenIdentityModal}
                  className="text-primary font-bold hover:underline text-[11px] cursor-pointer"
                >
                  {customerName ? 'Ubah' : 'Isi Data'}
                </button>
              </div>

              <div className="mb-3">
                <label className="block text-[11px] font-semibold text-gray-500 mb-1">
                  Catatan Pesanan <span className="font-normal text-gray-400">(opsional)</span>
                </label>
                <textarea
                  rows={2}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: Tidak pakai seledri, sambal dipisah..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50/70 dark:bg-slate-800/60 text-dark focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
                />
              </div>

              <div className="flex justify-between items-center mb-3.5">
                <div>
                  <span className="text-xs text-gray-400 block">Total Bayar:</span>
                  <span className="text-xl font-black text-primary">{formatRupiah(totalHarga)}</span>
                </div>
                <span className="text-xs text-gray-400 font-medium">{totalItemCount} Item</span>
              </div>

              <div className="flex gap-2">
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCart([]);
                      setCatatan('');
                      setIsCartMobileOpen(false);
                    }}
                    className="px-3.5 py-3 rounded-2xl font-bold text-sm border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 dark:hover:bg-rose-500/10 dark:hover:text-rose-400 dark:hover:border-rose-500/30 transition-all cursor-pointer"
                  >
                    Batalkan
                  </button>
                )}
                <button
                  disabled={cart.length === 0 || !storeStatus.isStoreOpen}
                  onClick={handleProceedToPayment}
                  className={`flex-1 py-3 rounded-2xl font-black text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    cart.length === 0 || !storeStatus.isStoreOpen
                      ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                      : 'bg-gradient-to-r from-primary to-rose-500 text-white shadow-md shadow-primary/25 hover:shadow-lg hover:-translate-y-0.5 active:scale-95'
                  }`}
                >
                  <span>{storeStatus.isStoreOpen ? 'Bayar via QRIS' : 'Warung Tutup'}</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>

        </div>
      </main>

      {/* ===== Floating Cart Bar Mobile (Clean & Unobtrusive) ===== */}
      {cart.length > 0 && (
        <div className="lg:hidden fixed bottom-3 left-3 right-3 z-40 animate-slide-up">
          <div className="bg-dark/95 backdrop-blur-md text-white rounded-2xl p-3.5 shadow-2xl border border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center font-bold text-white text-xs">
                {totalItemCount}
              </div>
              <div>
                <span className="text-[9px] text-gray-400 block uppercase font-bold tracking-wider">Total Pesanan</span>
                <span className="text-sm font-black text-white">{formatRupiah(totalHarga)}</span>
              </div>
            </div>

            <button
              onClick={() => setIsCartMobileOpen(true)}
              className="px-3.5 py-2 bg-gradient-to-r from-primary to-rose-500 rounded-xl text-xs font-bold text-white shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <span>Keranjang</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
      )}

      {/* ===== Mobile Cart Modal ===== */}
      <Modal isOpen={isCartMobileOpen} onClose={() => setIsCartMobileOpen(false)} title="Keranjang Pesanan" size="md">
        <div className="space-y-4">
          <div className="max-h-60 overflow-y-auto space-y-2">
            {cart.map((item) => (
              <div key={item.produkId} className="p-3 bg-gray-50 rounded-2xl border border-gray-100 flex items-center justify-between gap-2.5">
                <div className="flex-1 min-w-0">
                  <h4 className="font-bold text-dark text-xs truncate">{item.namaProduk}</h4>
                  <p className="text-xs font-semibold text-primary">{formatRupiah(item.harga)}</p>
                </div>
                <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-xl border border-gray-200">
                  <button onClick={() => updateQty(item.produkId, -1)} className="p-0.5 text-dark"><Minus size={11} /></button>
                  <span className="text-xs font-bold w-4 text-center">{item.jumlah}</span>
                  <button disabled={item.jumlah >= item.stok} onClick={() => updateQty(item.produkId, 1)} className="p-0.5 text-primary"><Plus size={11} /></button>
                </div>
                <button onClick={() => removeFromCart(item.produkId)} className="text-gray-300 hover:text-red-500 p-1">
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>

          <div className="p-3 bg-rose-50/50 rounded-2xl border border-rose-100 flex items-center justify-between text-xs">
            <div>
              <span className="text-[10px] text-gray-400 block">Pemesan:</span>
              <span className="font-bold text-dark">{customerName || 'Belum diisi'}</span>
            </div>
            <button onClick={handleOpenIdentityModal} className="text-primary font-bold text-xs underline cursor-pointer">
              {customerName ? 'Ubah' : 'Isi Data'}
            </button>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-gray-500 mb-1">
              Catatan Pesanan <span className="font-normal text-gray-400">(opsional)</span>
            </label>
            <textarea
              rows={2}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Contoh: Tidak pakai seledri, sambal dipisah..."
              className="w-full px-3 py-2 text-xs rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50/70 dark:bg-slate-800/60 text-dark focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
            />
          </div>

          <div className="flex justify-between items-center pt-2 gap-2">
            <div>
              <span className="text-[10px] text-gray-400 block uppercase font-bold">Total Bayar:</span>
              <span className="text-xl font-black text-primary">{formatRupiah(totalHarga)}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCart([]);
                  setCatatan('');
                  setIsCartMobileOpen(false);
                }}
                className="px-3.5 py-2.5 rounded-xl font-bold text-xs border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400 cursor-pointer"
              >
                Batalkan
              </button>
              <button
                disabled={!storeStatus.isStoreOpen}
                onClick={() => {
                  setIsCartMobileOpen(false);
                  handleProceedToPayment();
                }}
                className={`px-5 py-2.5 rounded-xl font-bold text-xs shadow-md ${
                  !storeStatus.isStoreOpen
                    ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                    : 'bg-gradient-to-r from-primary to-rose-500 text-white cursor-pointer active:scale-95'
                }`}
              >
                {storeStatus.isStoreOpen ? 'Lanjut ke QRIS' : 'Warung Tutup'}
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* ===== Identity Modal (Login Simpel Pelanggan) ===== */}
      <Modal isOpen={isIdentityModalOpen} onClose={() => setIsIdentityModalOpen(false)} title="Data Pemesan Online" size="sm">
        <form onSubmit={handleSaveIdentity} className="space-y-4">
          <p className="text-xs text-gray-500 leading-relaxed">
            Silakan masukkan nama dan nomor WhatsApp Anda agar dapur kami dapat mengirimkan <strong>notifikasi saat pesanan Anda selesai disiapkan</strong>.
          </p>

          {identityError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-100 text-red-600 text-xs font-bold flex items-center gap-2">
              <AlertCircle size={16} /> {identityError}
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-dark mb-1.5 block">Nama Lengkap Pemesan</label>
            <Input
              icon={User}
              placeholder="Contoh: Budi Santoso"
              value={tempName}
              onChange={(e) => setTempName(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="text-xs font-bold text-dark mb-1.5 block">Nomor WhatsApp Aktif</label>
            <Input
              icon={Phone}
              type="tel"
              placeholder="Contoh: 081234567890"
              value={tempPhone}
              onChange={(e) => setTempPhone(e.target.value)}
              required
            />
            <span className="text-[10px] text-gray-400 mt-1 block">Notifikasi kesiapan pesanan akan dikirim ke nomor ini</span>
          </div>

          <div className="pt-2">
            <Button type="submit" variant="primary" className="w-full">
              Simpan & Lanjutkan
            </Button>
          </div>
        </form>
      </Modal>

          {/* Input File Hidden untuk Screenshot Bukti Transfer (aktif di modal QRIS & modal sukses) */}
          <input
            ref={buktiInputRef}
            type="file"
            accept="image/png, image/jpeg, image/webp, image/*"
            onChange={handleSelectBuktiFile}
            className="hidden"
          />

      {/* ===== Payment Modal: QRIS ===== */}
      <Modal isOpen={isPaymentOpen} onClose={() => setIsPaymentOpen(false)} title="Pembayaran QRIS" size="md">
        <div className="space-y-4 text-center">
          {paymentError && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-100 text-red-600 text-xs font-bold flex items-center justify-center gap-2">
              <AlertCircle size={16} /> {paymentError}
            </div>
          )}

          {/* Info Ringkasan */}
          <div className="bg-dark text-white rounded-2xl p-3.5 flex items-center justify-between text-left shadow-sm">
            <div>
              <span className="text-[10px] text-gray-400 block font-medium">Pemesan: {customerName}</span>
              <span className="text-xs text-emerald-400 font-medium">WA: {customerPhone}</span>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-gray-400 block font-medium">Total Pembayaran</span>
              <span className="text-xl font-black text-primary">{formatRupiah(totalHarga)}</span>
            </div>
          </div>

          {/* Box QRIS Statis */}
          <div className="bg-white p-4 rounded-3xl border-2 border-dashed border-gray-200 inline-block shadow-xs max-w-full">
            <div className="flex items-center justify-between mb-2 px-2">
              <span className="text-[10px] font-black tracking-widest text-[#00569C]">QRIS</span>
              <span className="text-[9px] font-bold text-gray-400">PEMBAYARAN NASIONAL</span>
            </div>

            {/* QRIS Statis Merchant */}
            {qrisImage ? (
              <div className="w-56 h-56 mx-auto bg-white rounded-2xl border border-gray-100 flex items-center justify-center p-2 overflow-hidden">
                <img
                  src={qrisImage.startsWith('http') ? qrisImage : `/uploads/${qrisImage}`}
                  alt="QRIS Pembayaran BAKSOKU"
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-48 h-48 mx-auto bg-slate-50 rounded-2xl border border-gray-100 flex flex-col items-center justify-center p-2 relative overflow-hidden">
                {/* SVG QR Code Display */}
                <svg className="w-36 h-36" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
                  {/* Outer Frame */}
                  <rect width="100" height="100" fill="white" rx="8" />
                  {/* Patterns Top-Left */}
                  <rect x="10" y="10" width="24" height="24" rx="4" fill="#0F172A" />
                  <rect x="14" y="14" width="16" height="16" rx="2" fill="white" />
                  <rect x="18" y="18" width="8" height="8" rx="1" fill="#0F172A" />
                  {/* Top-Right */}
                  <rect x="66" y="10" width="24" height="24" rx="4" fill="#0F172A" />
                  <rect x="70" y="14" width="16" height="16" rx="2" fill="white" />
                  <rect x="74" y="18" width="8" height="8" rx="1" fill="#0F172A" />
                  {/* Bottom-Left */}
                  <rect x="10" y="66" width="24" height="24" rx="4" fill="#0F172A" />
                  <rect x="14" y="70" width="16" height="16" rx="2" fill="white" />
                  <rect x="18" y="74" width="8" height="8" rx="1" fill="#0F172A" />
                  {/* Random Data Blocks */}
                  <rect x="42" y="12" width="6" height="6" fill="#0F172A" />
                  <rect x="52" y="12" width="6" height="6" fill="#0F172A" />
                  <rect x="40" y="24" width="8" height="8" fill="#0F172A" />
                  <rect x="12" y="42" width="6" height="6" fill="#0F172A" />
                  <rect x="22" y="42" width="6" height="6" fill="#0F172A" />
                  <rect x="32" y="42" width="8" height="8" fill="#0F172A" />
                  <rect x="46" y="42" width="8" height="8" fill="#FF6B6B" />
                  <rect x="62" y="42" width="6" height="6" fill="#0F172A" />
                  <rect x="74" y="42" width="12" height="6" fill="#0F172A" />
                  <rect x="42" y="56" width="8" height="8" fill="#0F172A" />
                  <rect x="56" y="56" width="8" height="8" fill="#0F172A" />
                  <rect x="72" y="56" width="6" height="6" fill="#0F172A" />
                  <rect x="42" y="70" width="8" height="16" fill="#0F172A" />
                  <rect x="56" y="70" width="16" height="8" fill="#0F172A" />
                  <rect x="76" y="76" width="12" height="12" fill="#0F172A" />
                </svg>
                <span className="text-[10px] font-bold text-dark mt-0.5">BAKSOKU</span>
                <span className="text-[8px] text-gray-400">NMID: ID102003920192</span>
              </div>
            )}

            <p className="text-[10px] font-medium text-gray-500 mt-2">
              Scan via GoPay, OVO, Dana, ShopeePay, BCA, atau M-Banking
            </p>
          </div>

          {/* Instruksi */}
          <div className="bg-gray-50 p-3.5 rounded-2xl text-left border border-gray-100 text-xs space-y-1 text-gray-600">
            <p className="font-bold text-dark">Langkah Pembayaran:</p>
            <p>1. Scan QRIS di atas dengan aplikasi e-wallet / mobile banking.</p>
            <p>2. Transfer tepat: <strong className="text-primary">{formatRupiah(totalHarga)}</strong> dan screenshot bukti transfer.</p>
            <p>3. Upload screenshot bukti transfer di bawah ini ({storeStatus.wajibBuktiTransfer ? 'wajib' : 'opsional'}) lalu klik konfirmasi.</p>
            <p>4. Setelah pesanan masuk, kirim bukti transfer via WhatsApp ke Admin (<strong>{storeWaDisplay}</strong>).</p>
          </div>

          {/* Upload Screenshot Bukti Transfer */}
          <div className={`bg-gray-50 p-3.5 rounded-2xl border border-dashed text-left ${
            storeStatus.wajibBuktiTransfer && !buktiPreview ? 'border-amber-400' : 'border-gray-300'
          }`}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-dark flex items-center gap-1.5">
                <ImageIcon size={14} className="text-emerald-500" />
                Screenshot Bukti Transfer
                {storeStatus.wajibBuktiTransfer ? (
                  <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-extrabold">WAJIB</span>
                ) : (
                  <span className="text-[10px] font-normal text-gray-400">(Opsional)</span>
                )}
              </span>
              <span className="text-[10px] text-gray-400">JPG/PNG · Maks 5MB</span>
            </div>

            {buktiPreview ? (
              <div className="flex items-center gap-3 bg-white p-2.5 rounded-xl border border-gray-200">
                <img
                  src={buktiPreview}
                  alt="Preview Bukti Transfer"
                  className="w-14 h-14 object-cover rounded-lg border border-gray-200 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-dark truncate">{buktiFile?.name || 'Bukti Transfer'}</p>
                  <p className="text-[11px] text-emerald-500 font-semibold mt-0.5">✓ Siap dibagikan ke WA Admin</p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <button
                      type="button"
                      onClick={() => buktiInputRef.current?.click()}
                      className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                    >
                      Ganti Gambar
                    </button>
                    <button
                      type="button"
                      onClick={handleClearBuktiFile}
                      className="text-[11px] font-semibold text-red-500 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <X size={11} /> Hapus
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => buktiInputRef.current?.click()}
                className="w-full py-3 px-3 rounded-xl bg-white border border-gray-200 hover:border-emerald-400 text-xs font-bold text-dark flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Upload size={15} className="text-emerald-500" />
                <span>Pilih Screenshot Bukti Transfer</span>
              </button>
            )}
          </div>

          {/* Konfirmasi Bayar */}
          <button
            disabled={isSubmitting || isUploadingBukti || (storeStatus.wajibBuktiTransfer && !buktiFile && !buktiUrl)}
            onClick={handleSubmitOrder}
            className="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-2xl font-black text-sm shadow-md shadow-emerald-600/20 hover:shadow-lg transition-all active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
          >
            {isSubmitting || isUploadingBukti ? (
              <div className="w-5 h-5 border-3 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <CheckCircle2 size={18} strokeWidth={3} />
                <span>Saya Sudah Bayar (Kirim Pesanan)</span>
              </>
            )}
          </button>
        </div>
      </Modal>

      {/* ===== Success Order Ticket Modal ===== */}
      <Modal isOpen={isSuccessModalOpen} onClose={handleCloseSuccessModal} title="Pesanan Berhasil Masuk!" size="md">
        {successOrder && (
          <div className="text-center space-y-4">
            {/* Ticket Animation */}
            <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
              <CheckCircle2 size={32} strokeWidth={2.5} />
            </div>

            <div>
              <span className="text-[10px] uppercase font-bold tracking-widest text-gray-400">Nomor Antrean Anda</span>
              <div className="text-5xl font-black text-primary my-1 tracking-tight">
                #{successOrder.nomorAntrian}
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                <Clock size={13} className="animate-spin" /> Sedang Disiapkan di Dapur
              </span>
            </div>

            {/* Kirim Bukti Transfer ke WhatsApp Admin (Paling Utama Setelah Bayar) */}
            <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl p-3.5 text-xs text-left space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                  <MessageCircle size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Kirim Bukti Screenshot ke WA Admin</span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyAdminWa}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-800 border border-emerald-200 dark:border-emerald-700 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                  title="Salin nomor WhatsApp Admin"
                >
                  {copiedAdminWa ? <Check size={11} /> : <Copy size={11} />}
                  <span>{copiedAdminWa ? 'Tersalin' : ADMIN_WA_DISPLAY}</span>
                </button>
              </div>

              <p className="text-[11px] leading-relaxed text-emerald-800/90 dark:text-emerald-200/80">
                Kirimkan screenshot bukti transfer QRIS Anda ke WhatsApp Admin (<strong>{storeWaDisplay}</strong>) agar pembayaran segera diverifikasi.
              </p>

              {/* Preview atau Pilih Screenshot di Layar Sukses */}
              {buktiPreview ? (
                <div className="flex items-center gap-2.5 bg-white dark:bg-slate-900/70 p-2 rounded-xl border border-emerald-200/70 dark:border-emerald-800/60">
                  <img
                    src={buktiPreview}
                    alt="Bukti Transfer"
                    className="w-12 h-12 object-cover rounded-lg border border-gray-200 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-bold text-dark truncate">{buktiFile?.name || 'Screenshot Transfer'}</p>
                    <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      {isUploadingBukti
                        ? 'Mengunggah screenshot...'
                        : successOrder.buktiTransferUrl || buktiUrl
                          ? '✓ Link bukti transfer otomatis ikut terkirim di WA'
                          : '✓ Siap dibagikan ke WhatsApp Admin'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => buktiInputRef.current?.click()}
                    className="text-[10px] font-bold text-primary hover:underline shrink-0 cursor-pointer"
                  >
                    Ganti
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => buktiInputRef.current?.click()}
                  className="w-full py-2 px-3 rounded-xl bg-white dark:bg-slate-900/70 border border-dashed border-emerald-300 dark:border-emerald-700 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-1.5 hover:bg-emerald-50/50 transition-colors cursor-pointer"
                >
                  <Upload size={13} />
                  <span>Lampirkan Screenshot Bukti Transfer (Opsional)</span>
                </button>
              )}

              {/* Tombol Utama: Share ke WhatsApp Admin 085232971811 */}
              <button
                type="button"
                disabled={isUploadingBukti}
                onClick={() => handleShareBuktiTransferWA(successOrder)}
                className="w-full py-3 px-4 bg-[#25D366] hover:bg-[#1ebe5d] disabled:opacity-60 text-white rounded-xl font-extrabold text-xs sm:text-sm shadow-sm hover:shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
              >
                <MessageCircle size={18} />
                <span>Share Bukti Transfer via WhatsApp</span>
              </button>

              {/* Tombol Tambahan Khusus HP (Web Share API File Langsung) */}
              {canShareScreenshotFile && (
                <button
                  type="button"
                  onClick={() => handleNativeShareScreenshot(successOrder)}
                  className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                >
                  <Share2 size={15} />
                  <span>Bagikan File Gambar Screenshot Langsung</span>
                </button>
              )}
            </div>

            {/* Notification reminder */}
            <div className="bg-emerald-50/80 dark:bg-slate-800/80 border border-emerald-200 dark:border-slate-700 rounded-2xl p-3 text-xs text-emerald-800 dark:text-slate-200 text-left space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <Phone size={13} /> Notifikasi WhatsApp Aktif
              </div>
              <p className="text-[11px] leading-relaxed">
                Ketika pesanan Anda selesai disiapkan, kami akan mengirimkan pesan notifikasi ke WhatsApp: <strong>{successOrder.nomorHp}</strong>.
              </p>
            </div>

            {/* Summary */}
            <div className="bg-gray-50 rounded-2xl p-3.5 text-left border border-gray-100 text-xs space-y-1.5">
              <div className="flex justify-between font-bold text-dark">
                <span>Pemesan:</span>
                <span>{successOrder.namaPembeli}</span>
              </div>
              <div className="border-t border-gray-200/60 my-1" />
              <div className="space-y-1">
                {successOrder.detailPesanan?.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-gray-600">
                    <span>{item.produk?.namaProduk} x{item.jumlah}</span>
                    <span>{formatRupiah(item.subtotal)}</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-gray-200/60 pt-2 flex justify-between font-black text-dark text-sm">
                <span>Total:</span>
                <span className="text-primary">{formatRupiah(successOrder.totalHarga)}</span>
              </div>
            </div>

            {/* Close / New Order */}
            <div className="pt-1 flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setIsSuccessModalOpen(false);
                  setIsTrackModalOpen(true);
                  if (successOrder?.id) fetchTrackedOrder(successOrder.id);
                }}
              >
                Lacak Status
              </Button>
              <Button 
                variant="primary" 
                className="flex-1"
                onClick={handleCloseSuccessModal}
              >
                Pesan Menu Lain
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ===== Modal Lacak Status Pesanan ===== */}
      <Modal
        isOpen={isTrackModalOpen}
        onClose={() => setIsTrackModalOpen(false)}
        title="Status Pesanan Anda"
        size="sm"
      >
        {trackedOrder ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-gray-50 dark:bg-slate-800/70 border border-gray-200 dark:border-slate-700 text-center">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Nomor Antrean</p>
              <p className="text-3xl font-black text-primary mt-0.5">#{trackedOrder.nomorAntrian}</p>
              <div className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border">
                {trackedOrder.statusPesanan === 'selesai' ? (
                  <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 size={14} /> Selesai &amp; Siap Diambil
                  </span>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1">
                    <Clock size={14} /> Sedang Diproses di Dapur
                  </span>
                )}
              </div>
            </div>

            <div className="bg-gray-50 dark:bg-slate-800/50 rounded-xl p-3.5 text-xs space-y-1.5 border border-gray-200/80 dark:border-slate-700">
              <div className="flex justify-between font-bold text-dark">
                <span>Pemesan:</span>
                <span>{trackedOrder.namaPembeli}</span>
              </div>
              <div className="border-t border-gray-200 dark:border-slate-700 my-1" />
              {trackedOrder.detailPesanan?.map((item, idx) => (
                <div key={idx} className="flex justify-between text-gray-600 dark:text-slate-300">
                  <span>{item.produk?.namaProduk} x{item.jumlah}</span>
                  <span>{formatRupiah(item.subtotal)}</span>
                </div>
              ))}
              {trackedOrder.catatan && (
                <div className="pt-1.5 text-[11px] text-amber-700 dark:text-amber-400">
                  <strong>Catatan:</strong> {trackedOrder.catatan}
                </div>
              )}
              <div className="border-t border-gray-200 dark:border-slate-700 pt-2 flex justify-between font-black text-dark text-sm">
                <span>Total:</span>
                <span className="text-primary">{formatRupiah(trackedOrder.totalHarga)}</span>
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                icon={RefreshCw}
                isLoading={isTrackingLoading}
                onClick={() => fetchTrackedOrder(trackedOrder.id)}
                className="flex-1"
              >
                Refresh
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  if (trackedOrder.statusPesanan === 'selesai') {
                    dismissTrackedOrder();
                  } else {
                    setIsTrackModalOpen(false);
                  }
                }}
                className="flex-1"
              >
                {trackedOrder.statusPesanan === 'selesai' ? 'Sudah Diambil' : 'Tutup'}
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-center text-gray-500 py-6">Tidak ada pesanan aktif yang dilacak.</p>
        )}
      </Modal>
    </div>
  );
};

export default OrderOnline;
