// Web Bluetooth ESC/POS Thermal Printer Service (58mm / 32 karakter per baris)

const PRINTER_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb', // Printer thermal BLE umum (RPP02N, Eppos, Panda, VSC, Xprinter, Iware)
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // Printer thermal BLE alternatif
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC / Microchip BLE UART
  '0000ff00-0000-1000-8000-00805f9b34fb', // Printer BLE generik FF00
  '0000ffe0-0000-1000-8000-00805f9b34fb', // HM-10 / JDY BLE UART
  '0000fee7-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '0000af30-0000-1000-8000-00805f9b34fb',
];

const LINE_WIDTH = 32; // Standar kertas thermal 58mm
const CHUNK_SIZE = 20; // MTU aman untuk semua printer BLE 4.0+

let cachedDevice = null;
let cachedCharacteristic = null;

export const isBluetoothSupported = () => {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
};

export const getConnectedPrinterName = () => {
  if (cachedDevice && cachedDevice.gatt?.connected && cachedCharacteristic) {
    return cachedDevice.name || 'Printer Bluetooth';
  }
  return null;
};

export const disconnectPrinter = () => {
  try {
    if (cachedDevice?.gatt?.connected) {
      cachedDevice.gatt.disconnect();
    }
  } catch (err) {
    console.warn('Error disconnecting bluetooth printer:', err);
  } finally {
    cachedDevice = null;
    cachedCharacteristic = null;
  }
};

const sanitizeAscii = (text) => {
  return String(text ?? '')
    .replace(/\u00A0/g, ' ')
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, '');
};

const formatRupiahAscii = (num) => {
  const n = Math.round(Number(num) || 0);
  return `Rp ${n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
};

const formatDateAscii = (dateStr) => {
  const d = new Date(dateStr || Date.now());
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
};

const formatRow = (left, right, width = LINE_WIDTH) => {
  const l = sanitizeAscii(left);
  const r = sanitizeAscii(right);
  const maxLeft = Math.max(1, width - r.length - 1);
  const clippedLeft = l.length > maxLeft ? l.slice(0, maxLeft) : l;
  const spaces = Math.max(1, width - clippedLeft.length - r.length);
  return `${clippedLeft}${' '.repeat(spaces)}${r}`;
};

const wrapText = (text, width = LINE_WIDTH) => {
  const clean = sanitizeAscii(text);
  if (clean.length <= width) return [clean];
  const lines = [];
  let remaining = clean;
  while (remaining.length > width) {
    lines.push(remaining.slice(0, width));
    remaining = remaining.slice(width);
  }
  if (remaining) lines.push(remaining);
  return lines;
};

export const buildStrukEscPos = (data) => {
  const encoder = new TextEncoder();
  const bytes = [];

  const pushBytes = (...arr) => bytes.push(...arr);
  const pushText = (str) => {
    const encoded = encoder.encode(`${sanitizeAscii(str)}\n`);
    bytes.push(...encoded);
  };

  // ESC/POS commands
  const INIT = [0x1b, 0x40];
  const ALIGN_LEFT = [0x1b, 0x61, 0x00];
  const ALIGN_CENTER = [0x1b, 0x61, 0x01];
  const BOLD_ON = [0x1b, 0x45, 0x01];
  const BOLD_OFF = [0x1b, 0x45, 0x00];
  const SIZE_NORMAL = [0x1d, 0x21, 0x00];
  const SIZE_DOUBLE = [0x1d, 0x21, 0x11];
  const CUT_PARTIAL = [0x1d, 0x56, 0x42, 0x00];

  const divider = '-'.repeat(LINE_WIDTH);
  const doubleDivider = '='.repeat(LINE_WIDTH);

  const items = data.cartItems || data.detailPesanan || [];
  const total = data.totalHarga || 0;
  const isTunai = data.pembayaran?.metodeBayar === 'tunai' || data.metodeBayar === 'tunai';
  const bayar = data.nominalDiterima || data.pembayaran?.nominalDiterima || 0;
  const kembali = data.kembalian || data.pembayaran?.kembalian || 0;
  const metode = (data.pembayaran?.metodeBayar || data.metodeBayar || '-').toUpperCase();
  const nomorAntrian = data.nomorAntrian || data.pesanan?.nomorAntrian || '-';

  const alamatToko = (data.alamatToko || 'Jl. Raya Bakso No. 99, Jakarta').trim();

  // Init
  pushBytes(...INIT);

  // Header
  pushBytes(...ALIGN_CENTER, ...BOLD_ON, ...SIZE_DOUBLE);
  pushText('BAKSOKU');
  pushBytes(...SIZE_NORMAL, ...BOLD_OFF);
  pushText('Sistem Kasir & Antrian Cerdas');
  wrapText(alamatToko).forEach((line) => pushText(line));
  pushText(divider);

  // Nomor Antrian
  pushText('NOMOR ANTRIAN');
  pushBytes(...BOLD_ON, ...SIZE_DOUBLE);
  pushText(`#${nomorAntrian}`);
  pushBytes(...SIZE_NORMAL, ...BOLD_OFF);
  pushText(divider);

  // Info Transaksi
  pushBytes(...ALIGN_LEFT);
  pushText(formatRow('Tgl:', formatDateAscii(data.enteredAt || data.createdAt || new Date())));
  pushText(formatRow('Ksr:', data.user?.nama || 'Kasir'));
  pushText(formatRow('Plg:', data.namaPembeli || '-'));
  pushText(divider);

  // Daftar Item
  items.forEach((item) => {
    const nama = item.namaProduk || item.produk?.namaProduk || 'Menu';
    const harga = item.harga || item.produk?.harga || 0;
    const jumlah = item.jumlah || 1;
    const subtotal = item.subtotal ?? Number(harga) * Number(jumlah);

    pushBytes(...BOLD_ON);
    wrapText(nama).forEach((line) => pushText(line));
    pushBytes(...BOLD_OFF);
    pushText(formatRow(`${jumlah} x ${formatRupiahAscii(harga)}`, formatRupiahAscii(subtotal)));
  });

  pushText(divider);

  if (data.catatan) {
    pushBytes(...BOLD_ON);
    pushText('Catatan:');
    pushBytes(...BOLD_OFF);
    wrapText(String(data.catatan)).forEach((line) => pushText(line));
    pushText(divider);
  }

  // Total & Pembayaran
  pushBytes(...BOLD_ON);
  pushText(formatRow('TOTAL', formatRupiahAscii(total)));
  pushBytes(...BOLD_OFF);

  if (isTunai) {
    pushText(formatRow('TUNAI', formatRupiahAscii(bayar)));
    pushBytes(...BOLD_ON);
    pushText(formatRow('KEMBALI', formatRupiahAscii(kembali)));
    pushBytes(...BOLD_OFF);
  } else {
    pushBytes(...BOLD_ON);
    pushText(formatRow('METODE', metode));
    pushBytes(...BOLD_OFF);
  }

  pushText(doubleDivider);

  // Footer
  pushBytes(...ALIGN_CENTER);
  pushText('Terima Kasih Atas');
  pushText('Kunjungan Anda');
  pushText('');
  pushText('* Harap simpan struk ini *');
  pushText('sebagai nomor antrian');

  // Feed & Cut
  pushText('');
  pushText('');
  pushText('');
  pushBytes(...CUT_PARTIAL);

  return new Uint8Array(bytes);
};

const findWritableCharacteristic = async (server) => {
  const services = await server.getPrimaryServices();
  for (const service of services) {
    try {
      const characteristics = await service.getCharacteristics();
      const writable = characteristics.find(
        (c) => c.properties.writeWithoutResponse || c.properties.write
      );
      if (writable) return writable;
    } catch {
      // Lanjut cek service berikutnya
    }
  }
  return null;
};

export const connectPrinter = async () => {
  if (!isBluetoothSupported()) {
    throw new Error(
      'Browser tidak mendukung Web Bluetooth. Gunakan Google Chrome / Edge terbaru (HTTPS atau localhost).'
    );
  }

  // Gunakan kembali koneksi aktif jika printer masih terhubung
  if (cachedDevice && cachedDevice.gatt?.connected && cachedCharacteristic) {
    return {
      device: cachedDevice,
      characteristic: cachedCharacteristic,
      deviceName: cachedDevice.name || 'Printer Bluetooth',
    };
  }

  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: PRINTER_SERVICE_UUIDS,
  });

  device.addEventListener('gattserverdisconnected', () => {
    cachedCharacteristic = null;
  });

  const server = await device.gatt.connect();
  const characteristic = await findWritableCharacteristic(server);

  if (!characteristic) {
    device.gatt.disconnect();
    throw new Error(
      'Printer tidak memiliki layanan cetak BLE yang kompatibel. Jika memakai printer Bluetooth Classic di Android, gunakan opsi RawBT.'
    );
  }

  cachedDevice = device;
  cachedCharacteristic = characteristic;

  return {
    device,
    characteristic,
    deviceName: device.name || 'Printer Bluetooth',
  };
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const writeBytesToPrinter = async (characteristic, payload) => {
  const canWriteWithoutResponse = Boolean(characteristic.properties.writeWithoutResponse);

  for (let offset = 0; offset < payload.length; offset += CHUNK_SIZE) {
    const chunk = payload.slice(offset, offset + CHUNK_SIZE);
    if (canWriteWithoutResponse && typeof characteristic.writeValueWithoutResponse === 'function') {
      await characteristic.writeValueWithoutResponse(chunk);
    } else {
      await characteristic.writeValue(chunk);
    }
    await sleep(20);
  }
};

export const printStrukBluetooth = async (data) => {
  const { characteristic, deviceName } = await connectPrinter();
  const escposBytes = buildStrukEscPos(data);
  await writeBytesToPrinter(characteristic, escposBytes);
  return { deviceName };
};

export const printStrukRawBT = (data) => {
  const escposBytes = buildStrukEscPos(data);
  let binary = '';
  for (let i = 0; i < escposBytes.length; i++) {
    binary += String.fromCharCode(escposBytes[i]);
  }
  const base64 = btoa(binary);
  window.location.href = `rawbt:base64,${base64}`;
};
