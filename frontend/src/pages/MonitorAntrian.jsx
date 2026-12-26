import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  ListOrdered, Clock, CheckCircle2, 
  RefreshCw, User, Timer, Soup, MessageCircle, Smartphone, Phone,
  Check, Utensils, XCircle, AlertTriangle, Volume2, VolumeX, Image as ImageIcon
} from 'lucide-react';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import api from '../services/api';

const MonitorAntrian = () => {
  const [antrian, setAntrian] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [cancelingItem, setCancelingItem] = useState(null);
  const [isCanceling, setIsCanceling] = useState(false);
  const [previewBuktiUrl, setPreviewBuktiUrl] = useState(null);
  const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('bakso_antrian_sound') !== 'false');
  const knownOrderIdsRef = useRef(null);

  const playNotificationBeep = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const playTone = (freq, startOffset, duration) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.2, now + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration);
      };

      playTone(880, 0, 0.16);
      playTone(1174.66, 0.15, 0.25);
      setTimeout(() => ctx.close().catch(() => {}), 600);
    } catch {
      // Abaikan jika browser memblokir autoplay audio sebelum interaksi
    }
  }, []);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('bakso_antrian_sound', String(next));
      if (next) playNotificationBeep();
      return next;
    });
  };

  const fetchAntrian = useCallback(async () => {
    try {
      const res = await api.get('/pesanan/antrian');
      const list = Array.isArray(res.data) ? res.data : [];

      if (knownOrderIdsRef.current !== null) {
        const hasNewOrder = list.some((order) => !knownOrderIdsRef.current.has(order.id));
        if (hasNewOrder && soundEnabled) {
          playNotificationBeep();
        }
      }
      knownOrderIdsRef.current = new Set(list.map((order) => order.id));
      setAntrian(list);
    } catch (err) {
      console.error('Error fetching antrian:', err);
    } finally {
      setIsLoading(false);
    }
  }, [soundEnabled, playNotificationBeep]);

  useEffect(() => {
    fetchAntrian();
    // Auto-refresh setiap 10 detik
    const interval = setInterval(fetchAntrian, 10000);
    return () => clearInterval(interval);
  }, [fetchAntrian]);

  const formatWaNumber = (phone) => {
    if (!phone) return '';
    let clean = String(phone).replace(/\D/g, '');
    if (clean.startsWith('0')) clean = '62' + clean.slice(1);
    else if (clean.startsWith('8')) clean = '62' + clean;
    return clean;
  };

  const handleKirimWA = (item) => {
    const waNumber = formatWaNumber(item.nomorHp);
    if (!waNumber) {
      alert('Nomor WhatsApp pelanggan tidak tersedia');
      return;
    }

    const itemsText = item.detailPesanan?.map(d => `• ${d.produk?.namaProduk} x${d.jumlah}`).join('\n') || '';
    const catatanText = item.catatan ? `\n\n📝 *Catatan:* ${item.catatan}` : '';
    const pesan = `Halo Kak *${item.namaPembeli}*! 👋😊\n\n` +
      `Pesanan Anda di *BAKSOKU* dengan *Nomor Antrean #${item.nomorAntrian}* sudah *SELESAI* dan siap diambil! 🍜✅\n\n` +
      `🧾 *Rincian Menu:*\n${itemsText}${catatanText}\n\n` +
      `💳 *Total Bayar:* ${formatRupiah(item.totalHarga)} (Lunas)\n\n` +
      `Silakan tunjukkan pesan ini di konter pengambilan. Terima kasih sudah memesan di *BAKSOKU*! 🙏✨`;

    const url = `https://api.whatsapp.com/send?phone=${waNumber}&text=${encodeURIComponent(pesan)}`;
    window.open(url, '_blank');
  };

  const handleSelesai = async (item) => {
    setUpdatingId(item.id);
    try {
      await api.put(`/pesanan/${item.id}/status`);
      fetchAntrian();

      // Jika pesanan online dan ada nomor HP, tawarkan langsung kirim notifikasi WA
      if (item.nomorHp) {
        const confirmWa = window.confirm(`Pesanan #${item.nomorAntrian} selesai! Buka WhatsApp untuk kirim notifikasi ke ${item.namaPembeli}?`);
        if (confirmWa) {
          handleKirimWA(item);
        }
      }
    } catch (err) {
      console.error('Error updating status:', err);
    } finally {
      setUpdatingId(null);
    }
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  };

  const formatRupiah = (num) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(num);

  // Hitung durasi menunggu
  const getWaitTime = (enteredAt) => {
    if (!enteredAt) return '-';
    const diff = Math.floor((Date.now() - new Date(enteredAt).getTime()) / 60000);
    if (diff < 1) return 'Baru saja';
    return `${diff} menit`;
  };

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-dark">Monitor Antrian</h1>
          <p className="text-gray-400 text-sm mt-1">Kelola pesanan berdasarkan urutan FIFO (First In, First Out)</p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-yellow-50 border border-yellow-200 rounded-full text-yellow-700 text-sm font-medium">
            <Clock size={16} />
            <span>{antrian.length} antrian aktif</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            icon={soundEnabled ? Volume2 : VolumeX}
            onClick={toggleSound}
            title={soundEnabled ? 'Matikan suara notifikasi' : 'Nyalakan suara notifikasi'}
          >
            {soundEnabled ? 'Suara ON' : 'Suara OFF'}
          </Button>
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={() => { setIsLoading(true); fetchAntrian(); }}>
            Refresh
          </Button>
        </div>
      </div>

      {/* Queue Cards */}
      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
        </div>
      ) : antrian.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 text-gray-300">
          <ListOrdered size={56} className="mb-4" />
          <p className="text-lg font-medium text-gray-400">Tidak ada antrian saat ini</p>
          <p className="text-sm text-gray-300 mt-1">Semua pesanan sudah selesai diproses</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {antrian.map((item, index) => (
            <div 
              key={item.id} 
              className={`bg-white rounded-2xl border transition-all duration-200 overflow-hidden shadow-sm hover:shadow-md ${
                index === 0 ? 'border-primary/50 ring-2 ring-primary/20' : 'border-gray-200'
              }`}
            >
              {/* 1. NOMOR ANTRIAN & STATUS HEADER */}
              <div className={`px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b ${
                index === 0 ? 'bg-primary/5 border-primary/20' : 'bg-gray-50/80 border-gray-100'
              }`}>
                <div className="flex items-center gap-3">
                  {/* Badge Nomor Antrian */}
                  <div className={`px-3.5 py-1.5 rounded-xl font-black text-xl flex items-center gap-1.5 shadow-xs ${
                    index === 0 ? 'bg-primary text-white' : 'bg-gray-800 text-white'
                  }`}>
                    <span className="text-[11px] font-semibold uppercase tracking-wider opacity-80">Antrian</span>
                    <span>#{item.nomorAntrian}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {index === 0 ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-800 border border-amber-300 animate-pulse">
                        🔥 Sedang Diproses (Giliran #1)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-600">
                        Urutan ke-{index + 1}
                      </span>
                    )}

                    {/* Tipe Pesanan */}
                    {item.tipePesanan === 'online' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        <Smartphone size={12} /> Order Online (QRIS)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                        Kasir POS (Offline)
                      </span>
                    )}
                  </div>
                </div>

                {/* Waktu Masuk & Durasi Menunggu */}
                <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
                  <span className="flex items-center gap-1" title="Jam Masuk Pesanan">
                    <Clock size={13} className="text-gray-400" /> {formatTime(item.enteredAt)}
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1" title="Lama Waktu Menunggu">
                    <Timer size={13} className="text-gray-400" /> {getWaitTime(item.enteredAt)}
                  </span>
                </div>
              </div>

              {/* BODY: INFORMASI PEMBELI & DETAIL PRODUK */}
              <div className="p-5 space-y-4">
                {/* 2. INFORMASI PEMBELI (NAMA & NOMOR HP) */}
                <div className="bg-slate-50/90 dark:bg-slate-800/80 rounded-xl p-3.5 border border-slate-200/70 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Nama Pembeli */}
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-primary shrink-0 shadow-2xs mt-0.5">
                      <User size={16} />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
                        Nama Pembeli
                      </span>
                      <span className="text-base font-extrabold text-gray-900 dark:text-slate-100 block truncate" title={item.namaPembeli}>
                        {item.namaPembeli || 'Pelanggan'}
                      </span>
                    </div>
                  </div>

                  {/* Nomor HP Pembeli */}
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-emerald-600 shrink-0 shadow-2xs mt-0.5">
                      <Phone size={16} />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider block">
                        Nomor HP / WhatsApp
                      </span>
                      {item.nomorHp ? (
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className="text-sm font-extrabold text-emerald-800 bg-emerald-50 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30 px-2.5 py-0.5 rounded-md border">
                            {item.nomorHp}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs font-medium text-gray-400 italic block mt-0.5">
                          Tidak ada (Pesanan Offline)
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 3. RINCIAN PRODUK APA SAJA YANG DIBELI */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Utensils size={14} className="text-primary" /> Rincian Produk yang Dibeli
                    </span>
                    <span className="text-xs font-bold text-gray-600 bg-gray-100 px-2.5 py-0.5 rounded-md">
                      Total: {item.detailPesanan?.reduce((sum, d) => sum + d.jumlah, 0) || 0} Porsi
                    </span>
                  </div>

                  {/* List / Tabel Produk */}
                  <div className="border border-gray-200 rounded-xl overflow-hidden divide-y divide-gray-100 bg-white shadow-2xs">
                    {item.detailPesanan?.map((detail, idx) => (
                      <div key={idx} className="p-3 sm:px-4 flex items-center justify-between hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors">
                        <div className="flex items-center gap-3 min-w-0 pr-2">
                          <span className="w-5 h-5 rounded-full bg-primary/10 text-primary font-bold text-[11px] flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <span className="font-bold text-gray-900 text-sm block truncate">
                              {detail.produk?.namaProduk || 'Menu Produk'}
                            </span>
                            <span className="text-[11px] text-gray-400 font-medium">
                              {formatRupiah(detail.produk?.harga || (detail.subtotal / detail.jumlah))}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg text-xs font-black">
                            {detail.jumlah} Porsi
                          </span>
                          <span className="font-bold text-gray-900 text-sm w-24 text-right">
                            {formatRupiah(detail.subtotal)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {item.catatan && (
                    <div className="mt-3 px-3.5 py-2.5 bg-amber-50/80 dark:bg-amber-500/10 rounded-xl border border-amber-200/80 dark:border-amber-500/30">
                      <span className="text-[10px] text-amber-700 dark:text-amber-400 font-bold uppercase tracking-wider block mb-0.5">
                        Catatan Pesanan
                      </span>
                      <p className="text-xs sm:text-sm text-gray-800 dark:text-slate-200 whitespace-pre-line">
                        {item.catatan}
                      </p>
                    </div>
                  )}

                  {item.buktiTransferUrl && (
                    <div className="mt-3 px-3.5 py-2.5 bg-emerald-50/70 dark:bg-emerald-500/10 rounded-xl border border-emerald-200/80 dark:border-emerald-500/30 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={item.buktiTransferUrl}
                          alt="Bukti Transfer"
                          className="w-10 h-10 rounded-lg object-cover border border-emerald-200 shrink-0 cursor-pointer"
                          onClick={() => setPreviewBuktiUrl(item.buktiTransferUrl)}
                        />
                        <div className="min-w-0">
                          <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold uppercase tracking-wider block">
                            Bukti Transfer QRIS
                          </span>
                          <p className="text-xs text-gray-600 dark:text-slate-300 truncate">
                            Screenshot dilampirkan pembeli
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewBuktiUrl(item.buktiTransferUrl)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <ImageIcon size={13} />
                        <span>Lihat Bukti</span>
                      </button>
                    </div>
                  )}

                  {/* TOTAL TAGIHAN & STATUS PEMBAYARAN */}
                  <div className="mt-3 flex items-center justify-between px-3.5 py-2.5 bg-gray-50 rounded-xl border border-gray-200/80">
                    <div>
                      <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">
                        Total Tagihan
                      </span>
                      <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                        <Check size={13} /> Lunas (Pembayaran Berhasil)
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-lg sm:text-xl font-black text-primary">
                        {formatRupiah(item.totalHarga)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 4. ACTIONS */}
                <div className="pt-2 flex items-center justify-between gap-2.5 border-t border-gray-100 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setCancelingItem(item)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-xs font-bold transition-all cursor-pointer"
                    title="Batalkan / Tolak Pesanan Fiktif (Stok Dikembalikan)"
                  >
                    <XCircle size={14} />
                    <span>Batalkan</span>
                  </button>

                  <div className="flex items-center gap-2.5 flex-wrap ml-auto">
                    {item.nomorHp && (
                      <button
                        onClick={() => handleKirimWA(item)}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer"
                        title="Kirim Pesan WhatsApp Selesai ke Pelanggan"
                      >
                        <MessageCircle size={14} />
                        <span>Kirim WA</span>
                      </button>
                    )}
                    <Button
                      variant={index === 0 ? 'primary' : 'outline'}
                      size="sm"
                      icon={CheckCircle2}
                      isLoading={updatingId === item.id}
                      onClick={() => handleSelesai(item)}
                    >
                      Tandai Selesai
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Preview Bukti Transfer */}
      <Modal
        isOpen={!!previewBuktiUrl}
        onClose={() => setPreviewBuktiUrl(null)}
        title="Screenshot Bukti Transfer QRIS"
        size="sm"
      >
        {previewBuktiUrl && (
          <div className="space-y-4 text-center">
            <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-900 p-2">
              <img
                src={previewBuktiUrl}
                alt="Bukti Transfer QRIS"
                className="w-full max-h-[65vh] object-contain rounded-xl mx-auto"
              />
            </div>
            <Button
              type="button"
              variant="primary"
              className="w-full"
              onClick={() => setPreviewBuktiUrl(null)}
            >
              Tutup
            </Button>
          </div>
        )}
      </Modal>

      {/* Modal Konfirmasi Batalkan Pesanan */}
      <Modal
        isOpen={!!cancelingItem}
        onClose={() => !isCanceling && setCancelingItem(null)}
        title="Batalkan Pesanan?"
        size="sm"
      >
        <div className="text-center py-2">
          <div className="mx-auto w-14 h-14 rounded-full bg-rose-50 dark:bg-rose-500/15 flex items-center justify-center mb-4">
            <AlertTriangle size={28} className="text-rose-600 dark:text-rose-400" />
          </div>
          <p className="text-dark font-bold text-base mb-1">
            Antrian #{cancelingItem?.nomorAntrian} — {cancelingItem?.namaPembeli || 'Pelanggan'}
          </p>
          <p className="text-gray-500 text-xs leading-relaxed mb-6">
            Pesanan ini akan dihapus dari antrean (tidak masuk omzet) dan <strong>stok produk akan otomatis dikembalikan</strong>.
          </p>
          <div className="flex gap-3">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              disabled={isCanceling}
              onClick={() => setCancelingItem(null)}
            >
              Kembali
            </Button>
            <Button
              type="button"
              variant="primary"
              className="flex-1 !bg-rose-600 hover:!bg-rose-700"
              isLoading={isCanceling}
              onClick={async () => {
                if (!cancelingItem) return;
                setIsCanceling(true);
                try {
                  await api.delete(`/pesanan/${cancelingItem.id}/batal`);
                  setAntrian((prev) => prev.filter((a) => a.id !== cancelingItem.id));
                  setCancelingItem(null);
                } catch (err) {
                  alert(err.response?.data?.message || 'Gagal membatalkan pesanan');
                } finally {
                  setIsCanceling(false);
                }
              }}
            >
              Ya, Batalkan
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default MonitorAntrian;
