import React, { useState, useEffect } from 'react';
import { 
  History, Search, Calendar, Filter, ChevronDown, ChevronUp,
  User, Clock, Banknote, QrCode, Soup, Printer, Eye, EyeOff, CheckCircle2, Download, FileText,
  XCircle, AlertTriangle
} from 'lucide-react';
import * as XLSX from 'xlsx';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import RekapStruk from '../components/RekapStruk';
import Struk from '../components/Struk';
import api from '../services/api';
import { exportRiwayatToPDF } from '../utils/pdfExporter';

const formatDateForDisplay = (dateString) => {
  if (!dateString) return '';
  const [year, month, day] = dateString.split('-');
  return `${day}/${month}/${year}`;
};

const DateInputWithPicker = ({ label, value, onChange }) => {
  const [textValue, setTextValue] = useState(value ? formatDateForDisplay(value) : '');

  useEffect(() => {
    setTextValue(value ? formatDateForDisplay(value) : '');
  }, [value]);

  const handleTextChange = (e) => {
    const raw = e.target.value;
    if (!raw) {
      setTextValue('');
      onChange('');
      return;
    }

    const digits = raw.replace(/\D/g, '').slice(0, 8);
    let formatted = digits;
    if (digits.length > 4) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    } else if (digits.length > 2) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    }
    setTextValue(formatted);

    if (digits.length === 8) {
      const dd = Number(digits.slice(0, 2));
      const mm = Number(digits.slice(2, 4));
      const yyyy = Number(digits.slice(4, 8));
      const parsed = new Date(yyyy, mm - 1, dd);
      if (
        yyyy >= 1900 && yyyy <= 2100 &&
        parsed.getFullYear() === yyyy &&
        parsed.getMonth() === mm - 1 &&
        parsed.getDate() === dd
      ) {
        onChange(`${digits.slice(4, 8)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`);
      }
    }
  };

  return (
    <div>
      <label className="text-xs font-medium text-gray-500 mb-1 block">{label}</label>
      <div className="relative">
        <input
          type="text"
          inputMode="numeric"
          placeholder="dd/mm/yyyy"
          value={textValue}
          onChange={handleTextChange}
          className="w-full pl-3 pr-9 py-2 border border-gray-200 rounded-lg text-sm bg-white text-dark focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20"
        />
        <div
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-secondary cursor-pointer flex items-center justify-center"
          title="Pilih dari kalender"
        >
          <Calendar size={16} />
          <input
            type="date"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
            aria-label={`Pilih ${label} dari kalender`}
          />
        </div>
      </div>
    </div>
  );
};

const RiwayatPenjualan = () => {
  const [riwayat, setRiwayat] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [detailData, setDetailData] = useState(null);

  // Filters
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [filterMetode, setFilterMetode] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Struk & Cancel modal
  const [isRekapStrukOpen, setIsRekapStrukOpen] = useState(false);
  const [reprintStrukData, setReprintStrukData] = useState(null);
  const [cancelingTrx, setCancelingTrx] = useState(null);
  const [isCancelingTrx, setIsCancelingTrx] = useState(false);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 20;

  const fetchRiwayat = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      if (filterMetode) params.append('metodeBayar', filterMetode);

      const res = await api.get(`/riwayat?${params.toString()}`);
      setRiwayat(res.data);
    } catch (err) {
      console.error('Error fetching riwayat:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRiwayat();
  }, [startDate, endDate, filterMetode]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, riwayat]);

  const handlePresetDate = (days) => {
    const end = new Date();
    const start = new Date();
    
    // For '1 Hari', both start and end are today
    if (days > 1) {
      start.setDate(end.getDate() - (days - 1));
    }

    const formatDateInput = (d) => {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    };

    setStartDate(formatDateInput(start));
    setEndDate(formatDateInput(end));
  };

  // Detail expand
  const handleToggleDetail = async (id) => {
    if (expandedId === id) {
      setExpandedId(null);
      setDetailData(null);
      return;
    }
    try {
      const res = await api.get(`/riwayat/${id}`);
      setDetailData(res.data);
      setExpandedId(id);
    } catch (err) {
      console.error('Error fetching detail:', err);
    }
  };

  const formatRupiah = (num) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(num);

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  };

  // Local search filter
  const filteredRiwayat = riwayat.filter(item =>
    item.namaPembeli?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    String(item.nomorAntrian).includes(searchQuery)
  );

  const totalPages = Math.ceil(filteredRiwayat.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedRiwayat = filteredRiwayat.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  // Summary stats
  const totalPendapatan = filteredRiwayat.reduce((sum, item) => sum + Number(item.totalHarga), 0);
  const totalTransaksi = filteredRiwayat.length;
  const tunaiList = filteredRiwayat.filter(i => i.pembayaran?.metodeBayar === 'tunai');
  const qrisList = filteredRiwayat.filter(i => i.pembayaran?.metodeBayar === 'qris');
  const totalTunai = tunaiList.length;
  const totalQris = qrisList.length;
  const nominalTunai = tunaiList.reduce((sum, item) => sum + Number(item.totalHarga), 0);
  const nominalQris = qrisList.reduce((sum, item) => sum + Number(item.totalHarga), 0);

  const filterPeriodeLabel =
    startDate && endDate
      ? startDate === endDate
        ? formatDateForDisplay(startDate)
        : `${formatDateForDisplay(startDate)} s/d ${formatDateForDisplay(endDate)}`
      : startDate
      ? `${formatDateForDisplay(startDate)} s/d Sekarang`
      : endDate
      ? `s/d ${formatDateForDisplay(endDate)}`
      : 'Semua Waktu';

  const filterMetodeLabel = filterMetode ? filterMetode.toUpperCase() : 'Semua';

  // Export to Excel (dilengkapi ringkasan total jumlah transaksi & pendapatan)
  const exportToExcel = () => {
    const headerRows = [
      ['LAPORAN RIWAYAT TRANSAKSI - BAKSOKU'],
      ['Periode', filterPeriodeLabel],
      ['Metode Pembayaran', filterMetodeLabel],
      ['Tanggal Export', formatDate(new Date())],
      [],
      ['RINGKASAN PENJUALAN'],
      ['Total Jumlah Transaksi', totalTransaksi],
      ['Total Pendapatan (Rp)', totalPendapatan],
      ['Transaksi Tunai', `${totalTunai} Transaksi`, nominalTunai],
      ['Transaksi QRIS', `${totalQris} Transaksi`, nominalQris],
      [],
      [
        'No',
        'No. Antrian',
        'Nama Pembeli',
        'Kasir',
        'Tanggal Transaksi',
        'Metode Bayar',
        'Total Belanja',
        'Nominal Tunai',
        'Kembalian',
        'Status'
      ]
    ];

    const dataRows = filteredRiwayat.map((item, index) => [
      index + 1,
      item.nomorAntrian,
      item.namaPembeli,
      item.user?.nama || '-',
      formatDate(item.completedAt),
      item.pembayaran?.metodeBayar?.toUpperCase() || '-',
      Number(item.totalHarga),
      item.pembayaran?.metodeBayar === 'tunai' ? Number(item.pembayaran?.nominalDiterima || 0) : '-',
      item.pembayaran?.metodeBayar === 'tunai' ? Number(item.pembayaran?.kembalian || 0) : '-',
      item.statusPesanan
    ]);

    const totalRow = [
      '',
      '',
      `TOTAL KESELURUHAN (${totalTransaksi} Transaksi)`,
      '',
      '',
      '',
      totalPendapatan,
      '',
      '',
      ''
    ];

    const ws = XLSX.utils.aoa_to_sheet([...headerRows, ...dataRows, totalRow]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Riwayat Transaksi");

    // Atur lebar kolom agar rapi
    const wscols = [
      { wch: 24 }, // No / Label Ringkasan
      { wch: 20 }, // Antrian / Nilai Ringkasan
      { wch: 28 }, // Nama Pembeli
      { wch: 20 }, // Kasir
      { wch: 22 }, // Tanggal
      { wch: 15 }, // Metode
      { wch: 18 }, // Total
      { wch: 18 }, // Nominal
      { wch: 15 }, // Kembalian
      { wch: 12 }, // Status
    ];
    ws['!cols'] = wscols;

    // Simpan file
    const fileName = `Laporan_Penjualan_${startDate || 'Semua'}_sd_${endDate || 'Semua'}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  // Export to PDF
  const exportToPDF = () => {
    const fileName = `Laporan_Penjualan_${startDate || 'Semua'}_sd_${endDate || 'Semua'}.pdf`;
    exportRiwayatToPDF({
      data: filteredRiwayat,
      stats: {
        totalPendapatan,
        totalTransaksi,
        totalTunai,
        totalQris,
        nominalTunai,
        nominalQris
      },
      filterInfo: filterPeriodeLabel,
      metodeLabel: filterMetodeLabel,
      fileName
    });
  };

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-end gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-dark">Riwayat Transaksi</h1>
          <p className="text-gray-400 text-sm mt-1">Lihat rekap seluruh transaksi yang sudah selesai</p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-green-100 flex items-center justify-center">
              <Banknote size={20} className="text-green-600" />
            </div>
            <div>
              <p className="text-xs text-gray-400">Total Pendapatan</p>
              <p className="text-lg font-bold text-dark">{formatRupiah(totalPendapatan)}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
              <History size={20} className="text-blue-600" />
            </div>
            <div>
              <p className="text-xs text-gray-400">Total Transaksi</p>
              <p className="text-lg font-bold text-dark">{totalTransaksi}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-yellow-100 flex items-center justify-center">
              <Banknote size={20} className="text-yellow-600" />
            </div>
            <div>
              <p className="text-xs text-gray-400">Tunai</p>
              <p className="text-lg font-bold text-dark">{totalTunai} transaksi</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center">
              <QrCode size={20} className="text-purple-600" />
            </div>
            <div>
              <p className="text-xs text-gray-400">QRIS</p>
              <p className="text-lg font-bold text-dark">{totalQris} transaksi</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-6 shadow-sm">
        {/* Preset Buttons */}
        <div className="flex gap-2 mb-4 pb-4 border-b border-gray-50">
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => handlePresetDate(7)}
            className="text-xs py-1.5"
          >
            Minggu
          </Button>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => handlePresetDate(30)}
            className="text-xs py-1.5"
          >
            Bulan
          </Button>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => handlePresetDate(365)}
            className="text-xs py-1.5"
          >
            Tahun
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div className="sm:col-span-2 lg:col-span-2">
            <Input icon={Search} placeholder="Cari nama pembeli / no. antrian..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
          </div>
          <DateInputWithPicker label="Dari Tanggal" value={startDate} onChange={setStartDate} />
          <DateInputWithPicker label="Sampai Tanggal" value={endDate} onChange={setEndDate} />
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">Metode Pembayaran</label>
            <select value={filterMetode} onChange={(e) => setFilterMetode(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 bg-white">
              <option value="">Semua</option>
              <option value="tunai">Tunai</option>
              <option value="qris">QRIS</option>
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3 mt-1">
            <Button 
              variant="outline" 
              size="md" 
              icon={Download} 
              onClick={exportToExcel}
              disabled={filteredRiwayat.length === 0}
              className="w-full text-green-600 border-green-200 hover:bg-green-50 hover:border-green-300"
            >
              Export Excel
            </Button>
            <Button 
              variant="outline" 
              size="md" 
              icon={FileText} 
              onClick={exportToPDF}
              disabled={filteredRiwayat.length === 0}
              className="w-full text-rose-600 border-rose-200 hover:bg-rose-50 hover:border-rose-300"
            >
              Export PDF
            </Button>
          </div>
        </div>
      </div>

      {/* Transaction List */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center h-40">
            <div className="w-6 h-6 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
          </div>
        ) : filteredRiwayat.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-gray-300">
            <History size={36} className="mb-2" />
            <p className="text-sm text-gray-400">Belum ada riwayat transaksi</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {paginatedRiwayat.map((item) => (
              <div key={item.id}>
                {/* Row */}
                <div className="flex flex-wrap sm:flex-nowrap items-center px-4 sm:px-6 py-4 hover:bg-gray-50/50 transition-colors gap-y-3">
                  {/* Queue number */}
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-gray-50 flex flex-col items-center justify-center mr-3 sm:mr-4 shrink-0">
                    <span className="text-[9px] text-gray-400 uppercase">No.</span>
                    <span className="text-base sm:text-lg font-bold text-dark">{item.nomorAntrian}</span>
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-[200px]">
                    <div className="flex items-center gap-2 mb-0.5">
                      <User size={14} className="text-gray-400" />
                      <span className="font-semibold text-dark text-sm">{item.namaPembeli}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-400 mt-1 sm:mt-0">
                      <span className="flex items-center gap-1">
                        <Clock size={12} /> {formatDate(item.completedAt)}
                      </span>
                      <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        item.pembayaran?.metodeBayar === 'tunai' 
                          ? 'bg-yellow-50 text-yellow-700' 
                          : 'bg-purple-50 text-purple-700'
                      }`}>
                        {item.pembayaran?.metodeBayar === 'tunai' ? <Banknote size={10} /> : <QrCode size={10} />}
                        {item.pembayaran?.metodeBayar?.toUpperCase()}
                      </span>
                      {item.user && (
                        <span className="text-gray-300 flex items-center gap-1">
                          Kasir: {item.user.nama}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Total and Actions grouping for Mobile/Desktop */}
                  <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end ml-[3.25rem] sm:ml-0 pl-1 sm:pl-0 border-t sm:border-0 border-gray-100 pt-3 sm:pt-0">
                    <div className="text-left sm:text-right mr-4">
                      <p className="font-bold text-dark">{formatRupiah(item.totalHarga)}</p>
                      <span className="inline-flex items-center px-2 py-0.5 bg-green-50 text-green-600 text-[10px] font-semibold rounded-full mt-0.5">
                        <CheckCircle2 size={10} className="mr-1" /> Selesai
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleToggleDetail(item.id)}
                        className="p-2 rounded-lg text-gray-400 hover:text-secondary hover:bg-secondary/10 transition-colors cursor-pointer"
                        title="Detail"
                      >
                        {expandedId === item.id ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Expandable Detail */}
                {expandedId === item.id && detailData && (
                  <div className="px-4 sm:px-6 pb-4">
                    <div className="bg-gray-50 rounded-xl p-3 sm:p-4 sm:ml-[72px]">
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Detail Item</p>
                      <div className="space-y-2">
                        {detailData.detailPesanan?.map((detail, idx) => (
                          <div key={idx} className="flex items-center justify-between text-sm">
                            <div className="flex items-center gap-2">
                              <Soup size={14} className="text-gray-400" />
                              <span className="text-dark">{detail.produk?.namaProduk}</span>
                            </div>
                            <div className="flex items-center gap-4 text-gray-500">
                              <span>{detail.jumlah} x {formatRupiah(detail.produk?.harga || 0)}</span>
                              <span className="font-semibold text-dark w-24 text-right">{formatRupiah(detail.subtotal)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                      {detailData.catatan && (
                        <div className="mt-3 px-3 py-2 bg-amber-50/80 dark:bg-amber-500/10 rounded-lg border border-amber-200/80 dark:border-amber-500/30">
                          <p className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider mb-0.5">Catatan Pesanan</p>
                          <p className="text-xs sm:text-sm text-dark whitespace-pre-line">{detailData.catatan}</p>
                        </div>
                      )}
                      <div className="border-t border-gray-200 mt-3 pt-3 flex items-center justify-between gap-3 flex-wrap">
                        <div className="text-sm font-bold flex items-center gap-2">
                          <span>Total:</span>
                          <span className="text-primary">{formatRupiah(detailData.totalHarga)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            icon={XCircle}
                            onClick={() => setCancelingTrx(detailData)}
                            className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50 dark:text-rose-400 dark:border-rose-500/30 dark:hover:bg-rose-500/10"
                          >
                            Batalkan Transaksi
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            icon={Printer}
                            onClick={() => setReprintStrukData(detailData)}
                            className="text-xs"
                          >
                            Cetak Ulang Struk
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between bg-white px-4 py-3 border border-gray-100 rounded-2xl mt-4 shadow-sm gap-3">
          <div className="text-xs sm:text-sm text-gray-500 text-center sm:text-left">
            Menampilkan <span className="font-medium text-dark">{startIndex + 1}</span> hingga <span className="font-medium text-dark">{Math.min(startIndex + ITEMS_PER_PAGE, filteredRiwayat.length)}</span> dari <span className="font-medium text-dark">{filteredRiwayat.length}</span> transaksi
          </div>
          <div className="flex gap-2 w-full sm:w-auto justify-center">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
            >
              Sebelumnya
            </Button>
            <div className="flex items-center px-3 text-sm font-medium text-dark">
              Halaman {currentPage} dari {totalPages}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
            >
              Selanjutnya
            </Button>
          </div>
        </div>
      )}

      {/* Rekap Struk Modal */}
      <Modal isOpen={isRekapStrukOpen} onClose={() => setIsRekapStrukOpen(false)} title="Cetak Rekap Penjualan" size="sm">
        {isRekapStrukOpen && (
          <RekapStruk 
            data={filteredRiwayat} 
            stats={{ totalPendapatan, totalTransaksi, totalTunai, totalQris }}
            filterInfo={startDate === endDate && startDate !== '' ? formatDate(startDate).split(',')[0] : (startDate ? formatDate(startDate).split(',')[0] + ' s/d ' + (endDate ? formatDate(endDate).split(',')[0] : 'Sekarang') : 'Semua Waktu')}
            onClose={() => setIsRekapStrukOpen(false)} 
          />
        )}
      </Modal>

      {/* Cetak Ulang Struk Transaksi Modal */}
      <Modal isOpen={!!reprintStrukData} onClose={() => setReprintStrukData(null)} title="Cetak Ulang Struk" size="sm">
        {reprintStrukData && (
          <Struk
            data={reprintStrukData}
            onClose={() => setReprintStrukData(null)}
          />
        )}
      </Modal>

      {/* Modal Konfirmasi Batalkan Transaksi */}
      <Modal
        isOpen={!!cancelingTrx}
        onClose={() => !isCancelingTrx && setCancelingTrx(null)}
        title="Batalkan Transaksi?"
        size="sm"
      >
        <div className="text-center py-2">
          <div className="mx-auto w-14 h-14 rounded-full bg-rose-50 dark:bg-rose-500/15 flex items-center justify-center mb-4">
            <AlertTriangle size={28} className="text-rose-600 dark:text-rose-400" />
          </div>
          <p className="text-dark font-bold text-base mb-1">
            Antrian #{cancelingTrx?.nomorAntrian} — {cancelingTrx?.namaPembeli || 'Pelanggan'}
          </p>
          <p className="text-gray-500 text-xs leading-relaxed mb-6">
            Transaksi senilai <strong>{formatRupiah(cancelingTrx?.totalHarga || 0)}</strong> akan dihapus dari riwayat &amp; omzet penjualan, dan <strong>stok produk akan otomatis dikembalikan</strong>.
          </p>
          <div className="flex gap-3">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              disabled={isCancelingTrx}
              onClick={() => setCancelingTrx(null)}
            >
              Kembali
            </Button>
            <Button
              type="button"
              variant="primary"
              className="flex-1 !bg-rose-600 hover:!bg-rose-700"
              isLoading={isCancelingTrx}
              onClick={async () => {
                if (!cancelingTrx) return;
                setIsCancelingTrx(true);
                try {
                  await api.delete(`/pesanan/${cancelingTrx.id}/batal`);
                  setRiwayat((prev) => prev.filter((r) => r.id !== cancelingTrx.id));
                  if (expandedId === cancelingTrx.id) {
                    setExpandedId(null);
                    setDetailData(null);
                  }
                  setCancelingTrx(null);
                } catch (err) {
                  alert(err.response?.data?.message || 'Gagal membatalkan transaksi');
                } finally {
                  setIsCancelingTrx(false);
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

export default RiwayatPenjualan;
