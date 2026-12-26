import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import {
  Soup, ShoppingCart, ListOrdered, History, ArrowRight, TrendingUp, DollarSign, Activity, ChevronDown,
  QrCode, Upload, Trash2, CheckCircle2, Phone, MapPin, Power
} from 'lucide-react';
import useAuthStore from '../store/authStore';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';
import api from '../services/api';

const Dashboard = () => {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    produk: 0,
    antrian: 0,
    transaksiHariIni: 0,
    pendapatanHariIni: 0,
    pendapatanGrowth: null,
    transaksiGrowth: null
  });

  const [chartData, setChartData] = useState([]);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [chartFilter, setChartFilter] = useState('tahunan');
  const [rawRiwayat, setRawRiwayat] = useState([]);

  // QRIS Statis, Nomor WA & Alamat Warung states
  const [qrisImage, setQrisImage] = useState(null);
  const [noWaToko, setNoWaToko] = useState('');
  const [noWaInput, setNoWaInput] = useState('');
  const [alamatToko, setAlamatToko] = useState('');
  const [alamatInput, setAlamatInput] = useState('');
  const [orderOnlineOpen, setOrderOnlineOpen] = useState(true);
  const [wajibBuktiTransfer, setWajibBuktiTransfer] = useState(false);
  const [isTogglingOnline, setIsTogglingOnline] = useState(false);
  const [isQrisModalOpen, setIsQrisModalOpen] = useState(false);
  const [qrisFile, setQrisFile] = useState(null);
  const [qrisPreview, setQrisPreview] = useState(null);
  const [isSavingQris, setIsSavingQris] = useState(false);
  const [qrisNotice, setQrisNotice] = useState('');

  const formatRupiah = (num) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(num);

  const formatDate = (dateStr) => {
    return new Date(dateStr).toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  };

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const startQueryDate = new Date();
        startQueryDate.setMonth(0, 1);
        startQueryDate.setDate(startQueryDate.getDate() - 7);
        const startDateStr = startQueryDate.toISOString().split('T')[0];

        const [resProduk, resAntrian, resRiwayat, resQris] = await Promise.all([
          api.get('/produk'),
          api.get('/pesanan/antrian'),
          api.get(`/riwayat?startDate=${startDateStr}`),
          api.get('/auth/qris').catch(() => ({ data: { qrisImage: null } }))
        ]);

        setQrisImage(resQris.data?.qrisImage || null);
        setNoWaToko(resQris.data?.noWaToko || '');
        setAlamatToko(resQris.data?.alamatToko || '');
        setOrderOnlineOpen(resQris.data?.orderOnlineOpen !== false);
        setWajibBuktiTransfer(Boolean(resQris.data?.wajibBuktiTransfer));

        const riwayat = Array.isArray(resRiwayat.data) ? resRiwayat.data : [];

        // --- Calculate Today's & Yesterday's Stats ---
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const yesterday = new Date(today);
        yesterday.setDate(today.getDate() - 1);

        const todayTransactions = riwayat.filter(item => {
          const itemDate = new Date(item.completedAt);
          itemDate.setHours(0, 0, 0, 0);
          return itemDate.getTime() === today.getTime();
        });

        const yesterdayTransactions = riwayat.filter(item => {
          const itemDate = new Date(item.completedAt);
          itemDate.setHours(0, 0, 0, 0);
          return itemDate.getTime() === yesterday.getTime();
        });

        const pendapatanHariIni = todayTransactions.reduce((sum, item) => sum + Number(item.totalHarga), 0);
        const pendapatanKemarin = yesterdayTransactions.reduce((sum, item) => sum + Number(item.totalHarga), 0);

        const calcGrowth = (nowVal, prevVal) => {
          if (prevVal === 0 && nowVal === 0) return 0;
          if (prevVal === 0 && nowVal > 0) return 100;
          return Number((((nowVal - prevVal) / prevVal) * 100).toFixed(1));
        };

        setStats({
          produk: resProduk.data.length,
          antrian: resAntrian.data.length,
          transaksiHariIni: todayTransactions.length,
          pendapatanHariIni,
          pendapatanGrowth: calcGrowth(pendapatanHariIni, pendapatanKemarin),
          transaksiGrowth: calcGrowth(todayTransactions.length, yesterdayTransactions.length)
        });

        // --- Save raw data for filtering ---
        setRawRiwayat(riwayat);

        // --- Recent Transactions ---
        const sorted = [...riwayat].sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
        setRecentTransactions(sorted.slice(0, 5));

      } catch (error) {
        console.error("Gagal mengambil data dashboard:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, []);

  useEffect(() => {
    const list = Array.isArray(rawRiwayat) ? rawRiwayat : [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (chartFilter === 'mingguan') {
      const weeklyData = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
        weeklyData.push({
          name: dayNames[d.getDay()],
          fullDate: d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }),
          total: 0,
          dateValue: d.getTime()
        });
      }

      list.forEach(item => {
        const itemDate = new Date(item.completedAt);
        itemDate.setHours(0, 0, 0, 0);
        const target = weeklyData.find(w => w.dateValue === itemDate.getTime());
        if (target) {
          target.total += Number(item.totalHarga);
        }
      });
      setChartData(weeklyData);

    } else if (chartFilter === 'bulanan') {
      const currentMonth = today.getMonth();
      const currentYear = today.getFullYear();
      const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
      const monthlyData = [];
      for (let i = 1; i <= daysInMonth; i++) {
        monthlyData.push({
          name: i.toString(),
          fullDate: `${i} ${new Date(currentYear, currentMonth, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}`,
          total: 0,
          dateValue: i
        });
      }

      list.forEach(item => {
        const itemDate = new Date(item.completedAt);
        if (itemDate.getMonth() === currentMonth && itemDate.getFullYear() === currentYear) {
          monthlyData[itemDate.getDate() - 1].total += Number(item.totalHarga);
        }
      });
      setChartData(monthlyData);

    } else if (chartFilter === 'tahunan') {
      const currentYear = today.getFullYear();
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];
      const fullMonthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
      const yearlyData = monthNames.map((name, index) => ({
        monthIndex: index,
        name: name,
        fullDate: `${fullMonthNames[index]} ${currentYear}`,
        total: 0
      }));

      list.forEach(item => {
        const itemDate = new Date(item.completedAt);
        if (itemDate.getFullYear() === currentYear) {
          yearlyData[itemDate.getMonth()].total += Number(item.totalHarga);
        }
      });
      setChartData(yearlyData);
    }
  }, [chartFilter, rawRiwayat]);

  const handleToggleOrderOnline = async () => {
    setIsTogglingOnline(true);
    try {
      const next = !orderOnlineOpen;
      const res = await api.patch('/auth/order-online-status', { orderOnlineOpen: next });
      setOrderOnlineOpen(res.data.orderOnlineOpen !== false);
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal mengubah status Order Online');
    } finally {
      setIsTogglingOnline(false);
    }
  };

  const handleToggleWajibBukti = async () => {
    try {
      const next = !wajibBuktiTransfer;
      const res = await api.patch('/auth/order-online-status', { wajibBuktiTransfer: next });
      setWajibBuktiTransfer(Boolean(res.data.wajibBuktiTransfer));
    } catch (err) {
      setQrisNotice(err.response?.data?.message || 'Gagal mengubah pengaturan bukti transfer');
    }
  };

  const handleOpenQrisModal = () => {
    setQrisFile(null);
    setQrisPreview(qrisImage ? (qrisImage.startsWith('http') ? qrisImage : `/uploads/${qrisImage}`) : null);
    setNoWaInput(noWaToko || '');
    setAlamatInput(alamatToko || '');
    setQrisNotice('');
    setIsQrisModalOpen(true);
  };

  const handleQrisFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setQrisNotice('Ukuran gambar maksimal 5MB.');
      return;
    }
    setQrisFile(file);
    setQrisPreview(URL.createObjectURL(file));
    setQrisNotice('');
  };

  const handleSaveQris = async () => {
    setIsSavingQris(true);
    setQrisNotice('');
    try {
      const formData = new FormData();
      if (qrisFile) {
        formData.append('qrisImage', qrisFile);
      }
      formData.append('noWaToko', noWaInput.trim());
      formData.append('alamatToko', alamatInput.trim());
      const res = await api.put('/auth/qris', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setQrisImage(res.data.qrisImage);
      setNoWaToko(res.data.noWaToko || '');
      setAlamatToko(res.data.alamatToko || '');
      setIsQrisModalOpen(false);
    } catch (err) {
      setQrisNotice(err.response?.data?.message || 'Gagal menyimpan pengaturan QRIS & Nomor Warung');
    } finally {
      setIsSavingQris(false);
    }
  };

  const handleRemoveQris = async () => {
    setIsSavingQris(true);
    setQrisNotice('');
    try {
      const res = await api.put('/auth/qris', { removeImage: 'true' });
      setQrisImage(res.data.qrisImage);
      setQrisFile(null);
      setQrisPreview(null);
      setIsQrisModalOpen(false);
    } catch (err) {
      setQrisNotice(err.response?.data?.message || 'Gagal menghapus gambar QRIS');
    } finally {
      setIsSavingQris(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-[70vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
          <p className="text-gray-400 font-medium">Memuat Dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto pb-10">

      {/* Header Area */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-dark mb-1">Dashboard Overview</h1>
          <p className="text-sm text-gray-500">
            Ringkasan performa dan aktivitas BAKSOKU hari ini
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <Button
            variant="outline"
            icon={Power}
            isLoading={isTogglingOnline}
            onClick={handleToggleOrderOnline}
            className={orderOnlineOpen
              ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/30 dark:text-emerald-400'
              : 'border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400'}
          >
            Order Online: {orderOnlineOpen ? 'Buka' : 'Tutup'}
          </Button>
          <Button
            variant="outline"
            icon={QrCode}
            onClick={handleOpenQrisModal}
          >
            Pengaturan Toko
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">

        {/* Card 1: Pendapatan */}
        <div
          onClick={() => navigate('/admin/riwayat')}
          className="bg-white p-6 rounded-[1.5rem] border border-gray-100 shadow-sm cursor-pointer hover:shadow-md hover:-translate-y-1 transition-all"
        >
          <div className="flex justify-between items-start mb-4">
            <div>
              <p className="text-gray-500 text-sm font-medium mb-1">Total Pendapatan</p>
              <div className="flex items-center gap-2 mb-3">
                <h3 className="text-3xl font-bold text-dark tracking-tight">{formatRupiah(stats.pendapatanHariIni)}</h3>
              </div>
              <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-md ${
                (stats.pendapatanGrowth ?? 0) > 0
                  ? 'bg-green-50 text-green-600 dark:bg-green-500/15 dark:text-green-400'
                  : (stats.pendapatanGrowth ?? 0) < 0
                    ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'
                    : 'bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-400'
              }`}>
                <TrendingUp size={12} /> {(stats.pendapatanGrowth ?? 0) > 0 ? `+${stats.pendapatanGrowth}%` : `${stats.pendapatanGrowth ?? 0}%`}
              </span>
            </div>
            <div className="w-12 h-12 rounded-full bg-green-50 dark:bg-green-500/15 flex items-center justify-center shrink-0">
              <DollarSign size={22} className="text-green-500 dark:text-green-400" />
            </div>
          </div>
        </div>

        {/* Card 2: Transaksi */}
        <div
          onClick={() => navigate('/admin/pesanan')}
          className="bg-white p-6 rounded-[1.5rem] border border-gray-100 shadow-sm cursor-pointer hover:shadow-md hover:-translate-y-1 transition-all"
        >
          <div className="flex justify-between items-start mb-4">
            <div>
              <p className="text-gray-500 text-sm font-medium mb-1">Total Pesanan</p>
              <div className="flex items-center gap-2 mb-3">
                <h3 className="text-3xl font-bold text-dark tracking-tight">{stats.transaksiHariIni}</h3>
              </div>
              <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-md ${
                (stats.transaksiGrowth ?? 0) > 0
                  ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                  : (stats.transaksiGrowth ?? 0) < 0
                    ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'
                    : 'bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-400'
              }`}>
                <TrendingUp size={12} /> {(stats.transaksiGrowth ?? 0) > 0 ? `+${stats.transaksiGrowth}%` : `${stats.transaksiGrowth ?? 0}%`}
              </span>
            </div>
            <div className="w-12 h-12 rounded-full bg-blue-50 dark:bg-blue-500/15 flex items-center justify-center shrink-0">
              <ShoppingCart size={22} className="text-blue-500 dark:text-blue-400" />
            </div>
          </div>
        </div>

        {/* Card 3: Antrian */}
        <div
          onClick={() => navigate('/admin/antrian')}
          className="bg-white p-6 rounded-[1.5rem] border border-gray-100 shadow-sm cursor-pointer hover:shadow-md hover:-translate-y-1 transition-all"
        >
          <div className="flex justify-between items-start mb-4">
            <div>
              <p className="text-gray-500 text-sm font-medium mb-1">Antrian Aktif</p>
              <div className="flex items-center gap-2 mb-3">
                <h3 className="text-3xl font-bold text-dark tracking-tight">{stats.antrian}</h3>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-yellow-50 text-yellow-600 dark:bg-yellow-500/15 dark:text-yellow-400 px-2 py-1 rounded-md">
                <Activity size={12} /> Live
              </span>
            </div>
            <div className="w-12 h-12 rounded-full bg-yellow-50 dark:bg-yellow-500/15 flex items-center justify-center shrink-0">
              <ListOrdered size={22} className="text-yellow-500 dark:text-yellow-400" />
            </div>
          </div>
        </div>

        {/* Card 4: Produk */}
        <div
          onClick={() => navigate('/admin/produk')}
          className="bg-white p-6 rounded-[1.5rem] border border-gray-100 shadow-sm cursor-pointer hover:shadow-md hover:-translate-y-1 transition-all"
        >
          <div className="flex justify-between items-start mb-4">
            <div>
              <p className="text-gray-500 text-sm font-medium mb-1">Total Produk Menu</p>
              <div className="flex items-center gap-2 mb-3">
                <h3 className="text-3xl font-bold text-dark tracking-tight">{stats.produk}</h3>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-purple-50 text-purple-600 dark:bg-purple-500/15 dark:text-purple-400 px-2 py-1 rounded-md">
                <Soup size={12} /> Active
              </span>
            </div>
            <div className="w-12 h-12 rounded-full bg-purple-50 dark:bg-purple-500/15 flex items-center justify-center shrink-0">
              <Soup size={22} className="text-purple-500 dark:text-purple-400" />
            </div>
          </div>
        </div>

      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

        {/* Chart Area */}
        <div className="lg:col-span-2 bg-white p-6 rounded-[1.5rem] border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-dark">Performance Overview</h2>
            </div>
            <div className="relative">
              <select 
                value={chartFilter}
                onChange={(e) => setChartFilter(e.target.value)}
                className="appearance-none px-4 py-1.5 pr-8 bg-gray-50 border border-gray-100 text-dark rounded-full text-xs font-medium hover:bg-gray-100 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
              >
                <option value="mingguan">Mingguan</option>
                <option value="bulanan">Bulanan</option>
                <option value="tahunan">Tahunan</option>
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2">
                <ChevronDown size={14} className="text-gray-400" />
              </div>
            </div>
          </div>

          <div className="h-[300px] w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.2)" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: '#94a3b8' }}
                  dy={10}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  domain={chartData.some(d => d.total > 0) ? [0, 'auto'] : [0, 100000]}
                  ticks={chartData.some(d => d.total > 0) ? undefined : [0, 25000, 50000, 75000, 100000]}
                  tick={{ fontSize: 12, fill: '#94a3b8' }}
                  tickFormatter={(value) => {
                    if (value === 0) return 'Rp0';
                    if (value >= 1000000) {
                      const jt = value / 1000000;
                      return `Rp${Number.isInteger(jt) ? jt : jt.toFixed(1)}jt`;
                    }
                    if (value >= 1000) {
                      const rb = value / 1000;
                      return `Rp${Number.isInteger(rb) ? rb : rb.toFixed(1)}rb`;
                    }
                    return `Rp${value}`;
                  }}
                  width={68}
                />
                <Tooltip
                  cursor={{ fill: 'transparent' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', padding: '12px 16px' }}
                  labelStyle={{ fontWeight: 'bold', color: '#1e293b', marginBottom: '8px' }}
                  formatter={(value) => [formatRupiah(value), "Pendapatan"]}
                  labelFormatter={(label, payload) => {
                    if (payload && payload.length > 0) {
                      return payload[0].payload.fullDate;
                    }
                    return label;
                  }}
                />
                <Bar 
                  dataKey="total" 
                  fill="#FF6B6B"
                  radius={[6, 6, 6, 6]} 
                  barSize={32}
                  background={{ fill: 'rgba(148, 163, 184, 0.12)', radius: [6, 6, 6, 6] }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Activity List */}
        <div className="bg-white p-6 rounded-[1.5rem] border border-gray-100 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-dark">Aktivitas Terkini</h2>
            </div>
            <button className="w-8 h-8 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-gray-50">
              <span className="text-xl leading-none -mt-2">...</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto pr-2 space-y-4">
            {recentTransactions.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-gray-400 pb-10">
                <History size={32} className="mb-2 text-gray-300" />
                <p className="text-sm">Belum ada transaksi</p>
              </div>
            ) : (
              recentTransactions.map((trx, idx) => (
                <div key={trx.id} className="flex items-center justify-between p-3 rounded-2xl hover:bg-gray-50 transition-colors group cursor-pointer" onClick={() => navigate('/admin/riwayat')}>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gray-100 text-gray-600 flex items-center justify-center font-bold text-sm group-hover:bg-primary group-hover:text-white transition-colors">
                      #{trx.nomorAntrian}
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-dark">{trx.namaPembeli}</h4>
                      <p className="text-xs text-gray-400">{formatDate(trx.completedAt)}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-green-600">+{formatRupiah(trx.totalHarga)}</p>
                    <p className="text-[10px] text-gray-400 uppercase font-semibold">{trx.pembayaran?.metodeBayar || 'TUNAI'}</p>
                  </div>
                </div>
              ))
            )}
          </div>

          {recentTransactions.length > 0 && (
            <button
              onClick={() => navigate('/admin/riwayat')}
              className="mt-4 w-full py-3 text-sm font-bold text-primary bg-primary/5 hover:bg-primary/10 rounded-xl transition-colors"
            >
              Lihat Semua Transaksi
            </button>
          )}
        </div>

      </div>

      {/* Modal Pengaturan Toko (QRIS, Nomor WA & Alamat Struk) */}
      <Modal
        isOpen={isQrisModalOpen}
        onClose={() => setIsQrisModalOpen(false)}
        title="Pengaturan Toko & Struk"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-xs text-gray-500 leading-relaxed">
            Atur gambar <strong>QRIS Statis</strong>, <strong>Nomor WhatsApp Warung</strong>, dan <strong>Alamat Toko</strong> yang tampil pada struk pembayaran.
          </p>

          {qrisNotice && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs font-semibold">
              {qrisNotice}
            </div>
          )}

          {/* Input Nomor WhatsApp Warung */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-dark flex items-center gap-1.5">
              <Phone size={13} className="text-emerald-600" />
              <span>Nomor WhatsApp Warung / Toko</span>
            </label>
            <input
              type="tel"
              placeholder="Contoh: 085232971811"
              value={noWaInput}
              onChange={(e) => setNoWaInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>

          {/* Input Alamat Toko untuk Struk */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-dark flex items-center gap-1.5">
              <MapPin size={13} className="text-primary" />
              <span>Alamat Toko (Tampil di Struk)</span>
            </label>
            <input
              type="text"
              placeholder="Contoh: Jl. Raya Bakso No. 99, Jakarta"
              value={alamatInput}
              onChange={(e) => setAlamatInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>

          {/* Toggle Wajib Upload Bukti Transfer Order Online */}
          <div className="p-3 rounded-xl bg-gray-50 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-dark">Wajib Upload Bukti Transfer</p>
              <p className="text-[11px] text-gray-500">
                {wajibBuktiTransfer ? 'Aktif: Pembeli wajib upload screenshot QRIS.' : 'Nonaktif (Opsional): Cocok untuk testing / cepat.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleWajibBukti}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
                wajibBuktiTransfer
                  ? 'bg-emerald-600 text-white'
                  : 'bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-slate-200'
              }`}
            >
              {wajibBuktiTransfer ? 'ON (Wajib)' : 'OFF (Opsional)'}
            </button>
          </div>

          {/* Pratinjau QRIS */}
          <div className="p-4 rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-dashed border-gray-200 dark:border-slate-700 flex flex-col items-center justify-center">
            {qrisPreview ? (
              <img
                src={qrisPreview}
                alt="Preview QRIS Toko"
                className="w-48 h-48 object-contain rounded-xl bg-white p-2 border border-gray-200 shadow-xs"
              />
            ) : (
              <div className="w-48 h-40 flex flex-col items-center justify-center text-gray-400">
                <QrCode size={48} className="mb-2 text-gray-300" />
                <span className="text-xs font-semibold">Belum ada gambar QRIS</span>
              </div>
            )}

            <label className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold cursor-pointer transition-colors">
              <Upload size={14} />
              <span>{qrisPreview ? 'Pilih Gambar Lain' : 'Pilih dari Galeri'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleQrisFileChange}
                className="hidden"
              />
            </label>
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            {qrisImage && (
              <Button
                type="button"
                variant="outline"
                icon={Trash2}
                isLoading={isSavingQris}
                onClick={handleRemoveQris}
                className="text-rose-600 border-rose-200 hover:bg-rose-50"
              >
                Hapus
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => setIsQrisModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              icon={CheckCircle2}
              isLoading={isSavingQris}
              onClick={handleSaveQris}
              className="flex-1"
            >
              Simpan
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default Dashboard;
