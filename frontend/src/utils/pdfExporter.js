// Generator PDF 1.4 tanpa dependensi tambahan untuk Laporan Riwayat Penjualan (A4 Landscape)

const PAGE_W = 841.89;
const PAGE_H = 595.28;
const MARGIN_X = 32;
const MARGIN_TOP = 34;
const MARGIN_BOTTOM = 38;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 777.89 pt

const sanitizePdfText = (text) => {
  return String(text ?? '')
    .replace(/\u00A0/g, ' ')
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, '');
};

const escapePdfString = (text) => {
  return sanitizePdfText(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
};

// Estimasi lebar teks Helvetica (dalam point) agar perataan kanan/tengah dan pemotongan rapi
const estimateTextWidth = (text, fontSize, isBold = false) => {
  const clean = sanitizePdfText(text);
  let units = 0;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if ('ilI.,:;|\'! '.includes(ch)) units += 0.28;
    else if ('fjt()[]-'.includes(ch)) units += 0.34;
    else if ('mwMW@'.includes(ch)) units += 0.82;
    else if (ch >= 'A' && ch <= 'Z') units += 0.67;
    else if (ch >= '0' && ch <= '9') units += 0.56;
    else units += 0.52;
  }
  return units * fontSize * (isBold ? 1.05 : 1.0);
};

const clipTextToWidth = (text, maxWidth, fontSize, isBold = false) => {
  const clean = sanitizePdfText(text);
  if (estimateTextWidth(clean, fontSize, isBold) <= maxWidth) return clean;
  let result = clean;
  while (result.length > 1 && estimateTextWidth(`${result}...`, fontSize, isBold) > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result}...`;
};

const formatRupiahPlain = (num) => {
  const n = Math.round(Number(num) || 0);
  return `Rp ${n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
};

const formatDatePlain = (dateStr) => {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
};

const createPageBuilder = () => {
  const ops = [];

  const rectFill = (x, y, w, h, r, g, b) => {
    ops.push(`${r} ${g} ${b} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  };

  const rectStroke = (x, y, w, h, r, g, b, lineWidth = 0.6) => {
    ops.push(
      `${lineWidth} w ${r} ${g} ${b} RG ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`
    );
  };

  const line = (x1, y1, x2, y2, r, g, b, lineWidth = 0.6) => {
    ops.push(
      `${lineWidth} w ${r} ${g} ${b} RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`
    );
  };

  const text = (str, x, y, fontSize, { bold = false, color = [0.18, 0.2, 0.21], align = 'left', maxWidth = null } = {}) => {
    const fontKey = bold ? '/F2' : '/F1';
    const finalStr = maxWidth ? clipTextToWidth(str, maxWidth, fontSize, bold) : sanitizePdfText(str);
    const width = estimateTextWidth(finalStr, fontSize, bold);

    let drawX = x;
    if (align === 'right' && maxWidth != null) {
      drawX = x + maxWidth - width;
    } else if (align === 'center' && maxWidth != null) {
      drawX = x + (maxWidth - width) / 2;
    }

    ops.push(
      `BT ${fontKey} ${fontSize} Tf ${color[0]} ${color[1]} ${color[2]} rg 1 0 0 1 ${drawX.toFixed(2)} ${y.toFixed(2)} Tm (${escapePdfString(finalStr)}) Tj ET`
    );
  };

  return {
    rectFill,
    rectStroke,
    line,
    text,
    build: () => ops.join('\n'),
  };
};

export const buildRiwayatPdfBytes = ({ data, stats, filterInfo, metodeLabel }) => {
  const columns = [
    { key: 'no', label: 'No', width: 28, align: 'center' },
    { key: 'antrian', label: 'Antrian', width: 48, align: 'center' },
    { key: 'pembeli', label: 'Nama Pembeli', width: 136, align: 'left' },
    { key: 'kasir', label: 'Kasir', width: 96, align: 'left' },
    { key: 'tanggal', label: 'Tanggal Transaksi', width: 114, align: 'left' },
    { key: 'metode', label: 'Metode', width: 56, align: 'center' },
    { key: 'total', label: 'Total Belanja', width: 100, align: 'right' },
    { key: 'tunai', label: 'Nominal Tunai', width: 100, align: 'right' },
    { key: 'kembalian', label: 'Kembalian', width: 100, align: 'right' },
  ];

  const ROW_H = 21;
  const HEADER_H = 24;

  const pages = [];
  let page = createPageBuilder();
  let y = PAGE_H - MARGIN_TOP;

  const drawTableHeader = (p, startY) => {
    const topY = startY;
    const bottomY = topY - HEADER_H;
    p.rectFill(MARGIN_X, bottomY, CONTENT_W, HEADER_H, 0.18, 0.2, 0.21);

    let colX = MARGIN_X;
    columns.forEach((col) => {
      p.text(col.label, colX + 5, bottomY + 8, 8.5, {
        bold: true,
        color: [1, 1, 1],
        align: col.align,
        maxWidth: col.width - 10,
      });
      colX += col.width;
    });

    return bottomY;
  };

  // === Page 1 Header ===
  page.rectFill(MARGIN_X, y - 4, CONTENT_W, 4, 1.0, 0.42, 0.42);
  y -= 22;

  page.text('LAPORAN RIWAYAT PENJUALAN - KASIR BAKSOKU', MARGIN_X, y, 14, {
    bold: true,
    color: [0.18, 0.2, 0.21],
  });
  y -= 15;

  const metaLine = `Periode: ${filterInfo || 'Semua Waktu'}   |   Metode: ${metodeLabel || 'Semua'}   |   Dicetak: ${formatDatePlain(new Date())}`;
  page.text(metaLine, MARGIN_X, y, 8.5, { color: [0.42, 0.45, 0.5] });
  y -= 16;

  // === 4 Summary Boxes ===
  const boxGap = 10;
  const boxW = (CONTENT_W - boxGap * 3) / 4;
  const boxH = 44;
  const boxBottomY = y - boxH;

  const summaryBoxes = [
    {
      title: 'TOTAL JUMLAH TRANSAKSI',
      value: `${stats.totalTransaksi} Transaksi`,
      accent: [0.15, 0.39, 0.92],
    },
    {
      title: 'TOTAL PENDAPATAN',
      value: formatRupiahPlain(stats.totalPendapatan),
      accent: [0.09, 0.64, 0.29],
    },
    {
      title: 'PEMBAYARAN TUNAI',
      value: `${stats.totalTunai} Trx (${formatRupiahPlain(stats.nominalTunai || 0)})`,
      accent: [0.79, 0.54, 0.02],
    },
    {
      title: 'PEMBAYARAN QRIS',
      value: `${stats.totalQris} Trx (${formatRupiahPlain(stats.nominalQris || 0)})`,
      accent: [0.58, 0.2, 0.92],
    },
  ];

  summaryBoxes.forEach((box, idx) => {
    const bx = MARGIN_X + idx * (boxW + boxGap);
    page.rectFill(bx, boxBottomY, boxW, boxH, 0.98, 0.98, 0.99);
    page.rectStroke(bx, boxBottomY, boxW, boxH, 0.88, 0.9, 0.93, 0.7);
    page.rectFill(bx, boxBottomY, 3.5, boxH, box.accent[0], box.accent[1], box.accent[2]);
    page.text(box.title, bx + 10, boxBottomY + 28, 7.5, {
      bold: true,
      color: [0.45, 0.48, 0.55],
      maxWidth: boxW - 16,
    });
    page.text(box.value, bx + 10, boxBottomY + 11, 10.5, {
      bold: true,
      color: [0.12, 0.14, 0.18],
      maxWidth: boxW - 16,
    });
  });

  y = boxBottomY - 14;
  y = drawTableHeader(page, y);

  // === Table Rows ===
  data.forEach((item, index) => {
    if (y - ROW_H < MARGIN_BOTTOM + 28) {
      pages.push(page);
      page = createPageBuilder();
      y = PAGE_H - MARGIN_TOP;
      page.text('LAPORAN RIWAYAT PENJUALAN - KASIR BAKSOKU (Lanjutan)', MARGIN_X, y - 10, 10, {
        bold: true,
        color: [0.35, 0.38, 0.44],
      });
      y -= 20;
      y = drawTableHeader(page, y);
    }

    const rowBottom = y - ROW_H;
    if (index % 2 === 1) {
      page.rectFill(MARGIN_X, rowBottom, CONTENT_W, ROW_H, 0.97, 0.98, 0.99);
    }
    page.line(MARGIN_X, rowBottom, MARGIN_X + CONTENT_W, rowBottom, 0.9, 0.92, 0.94, 0.5);

    const isTunai = item.pembayaran?.metodeBayar === 'tunai';
    const rowValues = {
      no: String(index + 1),
      antrian: `#${item.nomorAntrian}`,
      pembeli: item.namaPembeli || '-',
      kasir: item.user?.nama || '-',
      tanggal: formatDatePlain(item.completedAt),
      metode: (item.pembayaran?.metodeBayar || '-').toUpperCase(),
      total: formatRupiahPlain(item.totalHarga),
      tunai: isTunai ? formatRupiahPlain(item.pembayaran?.nominalDiterima || 0) : '-',
      kembalian: isTunai ? formatRupiahPlain(item.pembayaran?.kembalian || 0) : '-',
    };

    let colX = MARGIN_X;
    columns.forEach((col) => {
      page.text(rowValues[col.key], colX + 5, rowBottom + 7, 8.2, {
        bold: col.key === 'total' || col.key === 'antrian',
        color: [0.18, 0.2, 0.21],
        align: col.align,
        maxWidth: col.width - 10,
      });
      colX += col.width;
    });

    y = rowBottom;
  });

  // === Grand Total Footer Row ===
  const TOTAL_ROW_H = 26;
  if (y - TOTAL_ROW_H < MARGIN_BOTTOM + 16) {
    pages.push(page);
    page = createPageBuilder();
    y = PAGE_H - MARGIN_TOP;
    y = drawTableHeader(page, y);
  }

  const totalBottom = y - TOTAL_ROW_H;
  page.rectFill(MARGIN_X, totalBottom, CONTENT_W, TOTAL_ROW_H, 1.0, 0.95, 0.95);
  page.rectStroke(MARGIN_X, totalBottom, CONTENT_W, TOTAL_ROW_H, 0.95, 0.72, 0.72, 0.8);

  const labelSpanW = columns.slice(0, 6).reduce((s, c) => s + c.width, 0);
  page.text(
    `TOTAL KESELURUHAN (${stats.totalTransaksi} Transaksi)`,
    MARGIN_X + 8,
    totalBottom + 9,
    9,
    { bold: true, color: [0.18, 0.2, 0.21], maxWidth: labelSpanW - 14 }
  );
  page.text(formatRupiahPlain(stats.totalPendapatan), MARGIN_X + labelSpanW + 5, totalBottom + 9, 9.5, {
    bold: true,
    color: [0.85, 0.2, 0.25],
    align: 'right',
    maxWidth: columns[6].width - 10,
  });

  pages.push(page);

  // Add page numbers & footer to each page
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    const footerY = 18;
    p.line(MARGIN_X, footerY + 11, MARGIN_X + CONTENT_W, footerY + 11, 0.88, 0.9, 0.93, 0.5);
    p.text('Kasir Baksoku - Laporan Penjualan', MARGIN_X, footerY, 7.5, { color: [0.5, 0.53, 0.58] });
    p.text(`Halaman ${idx + 1} dari ${totalPages}`, MARGIN_X, footerY, 7.5, {
      color: [0.5, 0.53, 0.58],
      align: 'right',
      maxWidth: CONTENT_W,
    });
  });

  // === Assemble PDF 1.4 Objects ===
  const encoder = new TextEncoder();
  const objects = [];

  // 1: Catalog, 2: Pages, 3: Font Helvetica, 4: Font Helvetica-Bold
  const pageObjNums = [];
  const firstPageObjNum = 5;

  pages.forEach((_, i) => {
    pageObjNums.push(firstPageObjNum + i * 2);
  });

  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(
    `<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>`
  );
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  pages.forEach((p, i) => {
    const contentObjNum = firstPageObjNum + i * 2 + 1;
    const streamStr = p.build();
    const streamLen = encoder.encode(streamStr).length;

    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>`
    );
    objects.push(`<< /Length ${streamLen} >>\nstream\n${streamStr}\nendstream`);
  });

  // Build binary buffer with exact byte offsets for xref
  const chunks = [];
  let offset = 0;
  const pushStr = (str) => {
    const bytes = encoder.encode(str);
    chunks.push(bytes);
    offset += bytes.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const offsets = [0];
  objects.forEach((body, idx) => {
    offsets.push(offset);
    pushStr(`${idx + 1} 0 obj\n${body}\nendobj\n`);
  });

  const xrefOffset = offset;
  pushStr(`xref\n0 ${objects.length + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  const totalBytes = chunks.reduce((sum, c) => sum + c.length, 0);
  const pdfBytes = new Uint8Array(totalBytes);
  let pos = 0;
  chunks.forEach((c) => {
    pdfBytes.set(c, pos);
    pos += c.length;
  });

  return pdfBytes;
};

export const exportRiwayatToPDF = ({ data, stats, filterInfo, metodeLabel, fileName }) => {
  const pdfBytes = buildRiwayatPdfBytes({ data, stats, filterInfo, metodeLabel });
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName || 'Laporan_Penjualan.pdf';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
