import React, { useState, useEffect } from 'react';
import { Printer, X, Bluetooth, CheckCircle2, AlertCircle, Unplug } from 'lucide-react';
import Button from './ui/Button';
import api from '../services/api';
import {
  printStrukBluetooth,
  printStrukRawBT,
  disconnectPrinter,
  getConnectedPrinterName,
  isBluetoothSupported
} from '../services/bluetoothPrinter';

const Struk = ({ data, onClose }) => {
  const [isPrintingBt, setIsPrintingBt] = useState(false);
  const [btStatus, setBtStatus] = useState(null); // { type: 'success' | 'error', message: string }
  const [connectedPrinter, setConnectedPrinter] = useState(() => getConnectedPrinterName());
  const [alamatToko, setAlamatToko] = useState(data?.alamatToko || 'Jl. Raya Bakso No. 99, Jakarta');

  useEffect(() => {
    let active = true;
    api.get('/auth/qris')
      .then((res) => {
        if (active && res.data?.alamatToko) {
          setAlamatToko(res.data.alamatToko);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const escapeHtml = (str) =>
    String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const formatRupiah = (num) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(num);

  const formatDate = (dateStr) => {
    const d = new Date(dateStr);
    return d.toLocaleString('id-ID', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  };

  const items = data.cartItems || data.detailPesanan || [];
  const total = data.totalHarga || 0;
  const isTunai = data.pembayaran?.metodeBayar === 'tunai' || data.metodeBayar === 'tunai';
  const bayar = data.nominalDiterima || data.pembayaran?.nominalDiterima || 0;
  const kembali = data.kembalian || data.pembayaran?.kembalian || 0;
  const metode = data.pembayaran?.metodeBayar || data.metodeBayar || '-';

  const htmlContent = `
    <html>
      <head>
        <title>Struk - BAKSOKU</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700&display=swap');
          @page { margin: 0; }
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { 
            font-family: 'JetBrains Mono', 'Courier New', monospace; 
            font-size: 12px; 
            width: 58mm; /* Standard 58mm thermal paper */
            margin: 0 auto;
            color: #000;
            line-height: 1.4;
          }
          .content-wrapper { padding: 10px; }
          .text-center { text-align: center; }
          .text-right { text-align: right; }
          .font-bold { font-weight: 700; }
          .divider { border-top: 1px dashed #000; margin: 8px 0; }
          .divider-bold { border-top: 2px dashed #000; margin: 8px 0; }
          .flex-between { display: flex; justify-content: space-between; }
          h1 { font-size: 16px; margin-bottom: 2px; }
          p { margin-bottom: 2px; }
          .mt-2 { margin-top: 8px; }
          .mb-2 { margin-bottom: 8px; }
          .queue-title { font-size: 10px; letter-spacing: 1px; }
          .queue-number { font-size: 32px; font-weight: 700; margin: 5px 0; }
          .item-row { margin-bottom: 4px; }
          .item-name { font-weight: 700; margin-bottom: 2px; }
        </style>
      </head>
      <body>
        <div class="content-wrapper">
          <!-- Header -->
          <div class="text-center mb-2">
            <h1>BAKSOKU</h1>
            <p style="font-size: 10px;">Sistem Kasir & Antrian Cerdas</p>
            <p style="font-size: 10px;">${escapeHtml(alamatToko)}</p>
          </div>
          
          <div class="divider"></div>
          
          <!-- Nomor Antrian -->
          <div class="text-center mt-2 mb-2">
            <p class="queue-title">NOMOR ANTRIAN</p>
            <div class="queue-number">${data.nomorAntrian || data.pesanan?.nomorAntrian || '-'}</div>
          </div>
          
          <div class="divider"></div>
          
          <!-- Info Transaksi -->
          <div style="font-size: 10px;">
            <div class="flex-between"><span>Tgl:</span><span>${formatDate(data.enteredAt || data.createdAt || new Date())}</span></div>
            <div class="flex-between"><span>Ksr:</span><span>${data.user?.nama || 'Kasir'}</span></div>
            <div class="flex-between"><span>Plg:</span><span>${data.namaPembeli || '-'}</span></div>
          </div>
          
          <div class="divider"></div>
          
          <!-- Items -->
          <div>
            ${items.map(item => `
              <div class="item-row">
                <div class="item-name">${item.namaProduk || item.produk?.namaProduk}</div>
                <div class="flex-between">
                  <span>${item.jumlah} x ${formatRupiah(item.harga || item.produk?.harga || 0)}</span>
                  <span>${formatRupiah(item.subtotal)}</span>
                </div>
              </div>
            `).join('')}
          </div>
          
          <div class="divider"></div>

          ${data.catatan ? `
          <div style="font-size: 10px; margin: 4px 0;">
            <div class="font-bold">Catatan:</div>
            <div>${escapeHtml(data.catatan)}</div>
          </div>
          <div class="divider"></div>
          ` : ''}
          
          <!-- Totals -->
          <div>
            <div class="flex-between font-bold">
              <span>TOTAL</span>
              <span>${formatRupiah(total)}</span>
            </div>
            
            ${isTunai ? `
              <div class="flex-between mt-2" style="font-size: 11px;">
                <span>TUNAI</span>
                <span>${formatRupiah(bayar)}</span>
              </div>
              <div class="flex-between font-bold" style="font-size: 11px;">
                <span>KEMBALI</span>
                <span>${formatRupiah(kembali)}</span>
              </div>
            ` : `
              <div class="flex-between mt-2 font-bold" style="font-size: 11px;">
                <span>METODE</span>
                <span style="text-transform: uppercase;">${metode}</span>
              </div>
            `}
          </div>
          
          <div class="divider-bold"></div>
          
          <!-- Footer -->
          <div class="text-center mt-2" style="font-size: 10px;">
            <p>Terima Kasih Atas</p>
            <p>Kunjungan Anda</p>
            <p class="mt-2" style="font-size: 9px;">* Harap simpan struk ini *</p>
            <p style="font-size: 9px;">sebagai nomor antrian</p>
          </div>
        </div>
        
        <script>
          window.onload = function() {
            window.print();
            setTimeout(function() { window.close(); }, 500);
          }
        </script>
      </body>
    </html>
  `;

  const handlePrint = () => {
    const printWindow = window.open('', '_blank', 'width=300,height=500');
    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  const handlePrintBluetooth = async () => {
    setBtStatus(null);
    setIsPrintingBt(true);
    try {
      const { deviceName } = await printStrukBluetooth({ ...data, alamatToko });
      setConnectedPrinter(deviceName);
      setBtStatus({
        type: 'success',
        message: `Struk berhasil dikirim ke printer Bluetooth (${deviceName})`
      });
    } catch (err) {
      // Abaikan pesan error jika user hanya menutup dialog pilih perangkat
      if (err?.name === 'NotFoundError') {
        setBtStatus({
          type: 'error',
          message: 'Pemilihan printer Bluetooth dibatalkan.'
        });
      } else {
        setBtStatus({
          type: 'error',
          message: err?.message || 'Gagal mencetak via Bluetooth. Pastikan printer aktif & berada dekat perangkat.'
        });
      }
    } finally {
      setIsPrintingBt(false);
    }
  };

  const handleDisconnectBt = () => {
    disconnectPrinter();
    setConnectedPrinter(null);
    setBtStatus(null);
  };

  const handlePrintRawBT = () => {
    printStrukRawBT({ ...data, alamatToko });
  };

  return (
    <div>
      {/* UI Preview (Appears in the Modal before printing) */}
      <div className="bg-gray-100/80 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700 p-3.5 rounded-2xl mb-5 mx-auto max-w-sm">
        <div className="max-h-[55vh] overflow-y-auto rounded-xl shadow-md">
          <div
            style={{ backgroundColor: '#ffffff', color: '#0f172a' }}
            className="w-full p-5 text-[11px] font-mono leading-relaxed"
          >
            <div className="text-center pb-3 border-b border-dashed border-gray-300">
              <h1 style={{ color: '#0f172a' }} className="font-extrabold text-sm tracking-wide">
                BAKSOKU
              </h1>
              <p style={{ color: '#64748b' }} className="text-[10px] mt-0.5">
                Sistem Kasir &amp; Antrian Cerdas
              </p>
              <p style={{ color: '#64748b' }} className="text-[10px] mt-0.5">
                {alamatToko}
              </p>
            </div>

            <div className="py-3 text-center border-b border-dashed border-gray-300">
              <p style={{ color: '#64748b' }} className="text-[10px] uppercase tracking-wider font-semibold">
                Nomor Antrian
              </p>
              <p style={{ color: '#0f172a' }} className="text-3xl font-black mt-0.5">
                {data.nomorAntrian || data.pesanan?.nomorAntrian || '-'}
              </p>
            </div>

            <div className="py-2.5 text-[10px] space-y-1 border-b border-dashed border-gray-300">
              <div className="flex justify-between">
                <span style={{ color: '#64748b' }}>Waktu:</span>
                <span style={{ color: '#0f172a' }}>{formatDate(data.enteredAt || data.createdAt || new Date())}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: '#64748b' }}>Pembeli:</span>
                <span style={{ color: '#0f172a' }} className="font-semibold">{data.namaPembeli || data.pesanan?.namaPembeli || 'Pelanggan'}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: '#64748b' }}>Metode:</span>
                <span style={{ color: '#0f172a' }} className="uppercase font-semibold">{metode}</span>
              </div>
            </div>

            {/* Items List for Preview */}
            <div className="py-3 space-y-2 border-b border-dashed border-gray-300">
              {items.map((item, idx) => (
                <div key={idx}>
                  <div style={{ color: '#0f172a' }} className="font-bold text-[11px] truncate">
                    {item.namaProduk || item.produk?.namaProduk}
                  </div>
                  <div style={{ color: '#475569' }} className="flex justify-between text-[10px]">
                    <span>{item.jumlah} x {formatRupiah(item.harga || item.produk?.harga || 0)}</span>
                    <span style={{ color: '#0f172a' }} className="font-semibold">{formatRupiah(item.subtotal)}</span>
                  </div>
                </div>
              ))}
            </div>

            {data.catatan && (
              <div className="py-2 border-b border-dashed border-gray-300 text-[10px]">
                <p style={{ color: '#475569' }} className="font-bold">Catatan:</p>
                <p style={{ color: '#0f172a' }} className="whitespace-pre-line">{data.catatan}</p>
              </div>
            )}

            <div className="pt-3 space-y-1 text-xs">
              <div className="flex justify-between items-center">
                <span style={{ color: '#475569' }} className="font-semibold">Total</span>
                <span style={{ color: '#0f172a' }} className="font-black text-sm">{formatRupiah(total)}</span>
              </div>
              {isTunai && (
                <>
                  <div className="flex justify-between text-[11px]">
                    <span style={{ color: '#64748b' }}>Tunai</span>
                    <span style={{ color: '#0f172a' }}>{formatRupiah(bayar)}</span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span style={{ color: '#64748b' }}>Kembali</span>
                    <span style={{ color: '#0f172a' }} className="font-semibold">{formatRupiah(kembali)}</span>
                  </div>
                </>
              )}
            </div>

            <p style={{ color: '#64748b' }} className="text-center mt-4 pt-3 border-t border-dashed border-gray-300 text-[10px]">
              Terima kasih atas kunjungan Anda!
            </p>
          </div>
        </div>
      </div>

      {/* Status Koneksi & Feedback Printer Bluetooth */}
      {connectedPrinter && (
        <div className="mb-3 px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 flex items-center justify-between gap-2 text-xs text-blue-700 dark:text-blue-300">
          <div className="flex items-center gap-1.5 min-w-0">
            <Bluetooth size={14} className="shrink-0" />
            <span className="font-semibold truncate">Terhubung: {connectedPrinter}</span>
          </div>
          <button
            type="button"
            onClick={handleDisconnectBt}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 dark:text-blue-300 hover:text-red-600 shrink-0 cursor-pointer"
            title="Putuskan koneksi printer"
          >
            <Unplug size={12} /> Putus
          </button>
        </div>
      )}

      {btStatus && (
        <div className={`mb-3 p-3 rounded-xl border text-xs font-medium flex flex-col gap-1.5 ${
          btStatus.type === 'success'
            ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
            : 'bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-300'
        }`}>
          <div className="flex items-start gap-2">
            {btStatus.type === 'success' ? (
              <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
            ) : (
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
            )}
            <span>{btStatus.message}</span>
          </div>
          {btStatus.type === 'error' && (
            <button
              type="button"
              onClick={handlePrintRawBT}
              className="self-start text-[11px] font-bold underline text-blue-700 hover:text-blue-900 cursor-pointer pl-6"
            >
              Alternatif Android: Cetak via Aplikasi RawBT →
            </button>
          )}
        </div>
      )}

      {/* Action Buttons */}
      <div className="space-y-2.5">
        <Button
          variant="secondary"
          className="w-full bg-blue-600 hover:bg-blue-700 text-white"
          onClick={handlePrintBluetooth}
          isLoading={isPrintingBt}
          icon={Bluetooth}
        >
          {isPrintingBt
            ? 'Mencetak Bluetooth...'
            : connectedPrinter
              ? `Print Bluetooth (${connectedPrinter})`
              : 'Print via Bluetooth'}
        </Button>

        {!isBluetoothSupported() && (
          <button
            type="button"
            onClick={handlePrintRawBT}
            className="w-full text-center text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
          >
            Browser tidak mendukung Web Bluetooth — Cetak via RawBT (Android)
          </button>
        )}

        <div className="flex gap-3">
          <Button variant="outline" className="flex-1" onClick={onClose} icon={X}>
            Tutup
          </Button>
          <Button variant="primary" className="flex-1" onClick={handlePrint} icon={Printer}>
            Cetak Biasa
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Struk;
