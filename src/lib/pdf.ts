import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDate, formatRupiah, formatWaktu } from './format';
import type { TransactionItem } from './types';

export interface BarisPdf {
  transaksi_id: string;
  tanggal: string;
  plat_nomor: string;
  nama_unit: string;
  pekerjaan: string;
  bengkel: string;
  total: number;
}

interface OpsiPdf {
  appName: string;
  periode: string;
  unitLabel: string;
  rows: BarisPdf[];
  total: number;
  includeItems: boolean;
  printedAt: string;
  itemsByTransaction?: Record<string, TransactionItem[]>;
}

export function cetakPdf(opsi: OpsiPdf): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const lebar = doc.internal.pageSize.getWidth();
  const margin = 14;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(opsi.appName || 'Buku Servis', margin, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Laporan perawatan kendaraan', margin, 24);
  doc.text(`Periode: ${opsi.periode}`, margin, 30);
  doc.text(`Unit: ${opsi.unitLabel}`, margin, 35);
  doc.text(`Dicetak: ${formatWaktu(opsi.printedAt)}`, margin, 40);

  const kolom = [
    { header: 'Tanggal', dataKey: 'tanggal' },
    { header: 'Unit', dataKey: 'unit' },
    { header: 'Plat', dataKey: 'plat' },
    { header: 'Pekerjaan', dataKey: 'pekerjaan' },
    { header: 'Bengkel', dataKey: 'bengkel' },
    { header: 'Total', dataKey: 'total' },
  ];

  const isi = opsi.rows.map((r) => {
    let pekerjaan = r.pekerjaan || '—';
    if (opsi.includeItems) {
      const items = opsi.itemsByTransaction?.[r.transaksi_id] || [];
      if (items.length) {
        pekerjaan += '\n' + items
          .map((it) => `${it.qty} ${it.nama_item} (${formatRupiah(it.subtotal)})`)
          .join('\n');
      }
    }
    return {
      tanggal: formatDate(r.tanggal),
      unit: r.nama_unit,
      plat: r.plat_nomor,
      pekerjaan,
      bengkel: r.bengkel || '—',
      total: formatRupiah(r.total),
    };
  });

  autoTable(doc, {
    startY: 46,
    head: [kolom.map((k) => k.header)],
    body: isi.map((r) => kolom.map((k) => r[k.dataKey as keyof typeof r])),
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8, lineColor: [213, 220, 225], textColor: [23, 33, 43], cellPadding: 2.5 },
    headStyles: { fillColor: [31, 78, 140], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 21 },
      1: { cellWidth: 30 },
      2: { cellWidth: 23 },
      3: { cellWidth: 'auto' },
      4: { cellWidth: 32 },
      5: { cellWidth: 25, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (opsi.includeItems && data.section === 'body' && data.column.index === 3) {
        data.cell.styles.fontSize = 6.8;
      }
    },
    didDrawPage: () => {
      const halaman = doc.getNumberOfPages();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(85, 99, 111);
      doc.text(`Halaman ${halaman}`, lebar - margin, doc.internal.pageSize.getHeight() - 8, { align: 'right' });
      doc.setTextColor(23, 33, 43);
    },
    margin: { left: margin, right: margin, bottom: 14 },
  });

  const akhirY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 60;
  const y = Math.min(akhirY + 10, doc.internal.pageSize.getHeight() - 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Total keseluruhan: ${formatRupiah(opsi.total)}`, lebar - margin, y, { align: 'right' });

  const namaFile = `buku-servis-${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(namaFile);
}

export interface BarisPdfBbm {
  tanggal: string;
  plat_nomor: string;
  nama_unit: string;
  jenis_bbm: string;
  odometer_sebelum: number;
  odometer_baru: number;
  jarak: number;
  liter: number;
  konsumsi_km_per_liter: number;
  nominal: number;
}

interface OpsiPdfBbm {
  appName: string;
  periode: string;
  unitLabel: string;
  rows: BarisPdfBbm[];
  totalNominal: number;
  totalLiter: number;
  totalJarak: number;
  rataRataKmPerLiter: number;
  printedAt: string;
}

export function cetakPdfBbm(opsi: OpsiPdfBbm): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const lebar = doc.internal.pageSize.getWidth();
  const margin = 14;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(opsi.appName || 'Buku Servis', margin, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Laporan konsumsi bahan bakar (BBM)', margin, 24);
  doc.text(`Periode: ${opsi.periode}`, margin, 30);
  doc.text(`Unit: ${opsi.unitLabel}`, margin, 35);
  doc.text(`Dicetak: ${formatWaktu(opsi.printedAt)}`, margin, 40);

  const kolom = [
    'Tanggal',
    'Unit',
    'BBM',
    'Odometer (km)',
    'Jarak',
    'Liter',
    'Rasio',
    'Nominal',
  ];

  const isi = opsi.rows.map((r) => [
    formatDate(r.tanggal),
    `${r.plat_nomor}\n${r.nama_unit}`,
    r.jenis_bbm,
    `${r.odometer_sebelum.toLocaleString('id-ID')} -> ${r.odometer_baru.toLocaleString('id-ID')}`,
    `${r.jarak.toLocaleString('id-ID')} km`,
    `${r.liter.toLocaleString('id-ID', { maximumFractionDigits: 2 })} L`,
    `1:${r.konsumsi_km_per_liter.toLocaleString('id-ID', { maximumFractionDigits: 2 })}`,
    formatRupiah(r.nominal),
  ]);

  autoTable(doc, {
    startY: 46,
    head: [kolom],
    body: isi,
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 7.8, lineColor: [213, 220, 225], textColor: [23, 33, 43], cellPadding: 2.2 },
    headStyles: { fillColor: [31, 78, 140], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 32 },
      2: { cellWidth: 22 },
      3: { cellWidth: 32 },
      4: { cellWidth: 18, halign: 'right' },
      5: { cellWidth: 17, halign: 'right' },
      6: { cellWidth: 15, halign: 'right', fontStyle: 'bold' },
      7: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
    },
    didDrawPage: () => {
      const halaman = doc.getNumberOfPages();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(85, 99, 111);
      doc.text(`Halaman ${halaman}`, lebar - margin, doc.internal.pageSize.getHeight() - 8, { align: 'right' });
      doc.setTextColor(23, 33, 43);
    },
    margin: { left: margin, right: margin, bottom: 14 },
  });

  const akhirY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 60;
  const y = Math.min(akhirY + 10, doc.internal.pageSize.getHeight() - 28);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `Total jarak: ${opsi.totalJarak.toLocaleString('id-ID')} km   |   Total liter: ${opsi.totalLiter.toLocaleString('id-ID', { maximumFractionDigits: 2 })} L   |   Rata-rata: 1:${opsi.rataRataKmPerLiter.toLocaleString('id-ID', { maximumFractionDigits: 2 })} (${opsi.rataRataKmPerLiter.toLocaleString('id-ID', { maximumFractionDigits: 2 })} km/L)`,
    margin,
    y
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Total biaya BBM: ${formatRupiah(opsi.totalNominal)}`, lebar - margin, y + 7, { align: 'right' });

  doc.save(`riwayat-bbm-${new Date().toISOString().slice(0, 10)}.pdf`);
}
