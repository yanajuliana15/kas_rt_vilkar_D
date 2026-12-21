import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const bulan = parseInt(searchParams.get('bulan') || String(new Date().getMonth() + 1));
  const tahun = parseInt(searchParams.get('tahun') || String(new Date().getFullYear()));

  const namaBulan = [
    '', 'Januari','Februari','Maret','April','Mei','Juni',
    'Juli','Agustus','September','Oktober','November','Desember'
  ];

  const pad = (n: number) => String(n).padStart(2, '0');
  const awalBulanStr  = `${tahun}-${pad(bulan)}-01`;
  const akhirBulanStr = bulan === 12
    ? `${tahun + 1}-01-01`
    : `${tahun}-${pad(bulan + 1)}-01`;

  // ===== 1. DAFTAR GANG dari Struktur.koordinatorGang =====
  const strukturGang = await prisma.struktur.findMany({
    where: { koordinatorGang: { not: null } },
    select: { koordinatorGang: true },
  });
  const gangs: string[] = Array.from(
    new Set(
      strukturGang
        .map((s) => s.koordinatorGang)
        .filter((g): g is string => !!g && g.trim() !== '')
    )
  ).sort();

  // ===== 2. SEMUA TRANSAKSI MASUK BULAN INI =====
  const trxMasuk = await prisma.kasTransaction.findMany({
    where: {
      jenis: 'masuk',
      tanggal: { gte: awalBulanStr, lt: akhirBulanStr },
    },
    select: { jumlah: true, keterangan: true, kategori: true },
  });

  // Kelompokkan pemasukan per gang (cocokkan nama gang di keterangan/kategori)
  const pemasukanMap = new Map<string, number>();
  gangs.forEach((g) => pemasukanMap.set(g, 0));

  trxMasuk.forEach((t) => {
    const teks = `${t.keterangan ?? ''} ${t.kategori ?? ''}`.toLowerCase();
    const cocok = gangs.find((g) => teks.includes(g.toLowerCase()));
    if (cocok) {
      pemasukanMap.set(cocok, (pemasukanMap.get(cocok) ?? 0) + Number(t.jumlah));
    }
  });

  const totalPemasukan = trxMasuk.reduce((a, b) => a + Number(b.jumlah), 0);

  // ===== 3. TOTAL PENGELUARAN BULAN INI =====
  const trxKeluar = await prisma.kasTransaction.aggregate({
    where: {
      jenis: 'keluar',
      tanggal: { gte: awalBulanStr, lt: akhirBulanStr },
    },
    _sum: { jumlah: true },
  });
  const totalPengeluaran = Number(trxKeluar._sum.jumlah || 0);

  // ===== 4. SALDO AWAL (sebelum bulan ini) =====
  const [masukSebelum, keluarSebelum] = await Promise.all([
    prisma.kasTransaction.aggregate({
      where: { jenis: 'masuk', tanggal: { lt: awalBulanStr } },
      _sum: { jumlah: true },
    }),
    prisma.kasTransaction.aggregate({
      where: { jenis: 'keluar', tanggal: { lt: awalBulanStr } },
      _sum: { jumlah: true },
    }),
  ]);
  const saldoAwal =
    Number(masukSebelum._sum.jumlah || 0) -
    Number(keluarSebelum._sum.jumlah || 0);

  // ===== 5. HITUNG =====
  const sisa = totalPemasukan - totalPengeluaran;
  const sisaSaldo = saldoAwal + sisa;

  // ===== 6. BUILD EXCEL =====
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(`Laporan ${namaBulan[bulan]} ${tahun}`);

  // Judul
  ws.mergeCells('A1:D1');
  ws.getCell('A1').value = `LAPORAN KEUANGAN BULAN ${namaBulan[bulan].toUpperCase()} ${tahun}`;
  ws.getCell('A1').font = { bold: true, size: 14 };
  ws.getCell('A1').alignment = { horizontal: 'center' };

  // Header tabel
  const headerRow = ws.getRow(3);
  headerRow.values = ['No', 'Nama Gang', 'Pemasukan (Rp)', 'Keterangan'];
  headerRow.font = { bold: true };
  headerRow.alignment = { horizontal: 'center' };
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
    cell.border = {
      top: { style: 'thin' }, bottom: { style: 'thin' },
      left: { style: 'thin' }, right: { style: 'thin' },
    };
  });

  // Isi data per gang
  let rowIdx = 4;
  gangs.forEach((g, i) => {
    const row = ws.getRow(rowIdx++);
    row.values = [i + 1, g, pemasukanMap.get(g) ?? 0, ''];
    row.getCell(3).numFmt = '#,##0';
  });

  // Ringkasan
  const summaryRows: [string, number][] = [
    ['TOTAL PEMASUKAN', totalPemasukan],
    ['TOTAL PENGELUARAN', totalPengeluaran],
    ['SISA (Pemasukan - Pengeluaran)', sisa],
    ['SALDO AWAL BULAN', saldoAwal],
    ['SISA SALDO AKHIR', sisaSaldo],
  ];

  summaryRows.forEach(([label, val]) => {
    const row = ws.getRow(rowIdx++);
    row.getCell(2).value = label;
    row.getCell(3).value = val;
    row.getCell(3).numFmt = '#,##0';
    row.getCell(2).font = { bold: true };
    row.getCell(3).font = { bold: true };
    if (label === 'SISA SALDO AKHIR') {
      row.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
      row.getCell(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
    }
  });

  // Border semua sel data
  const lastRow = rowIdx - 1;
  for (let r = 3; r <= lastRow; r++) {
    ws.getRow(r).eachCell({ includeEmpty: true }, (cell) => {
      cell.border = {
        top: { style: 'thin' }, bottom: { style: 'thin' },
        left: { style: 'thin' }, right: { style: 'thin' },
      };
    });
  }

  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = 30;
  ws.getColumn(3).width = 20;
  ws.getColumn(4).width = 25;

  const buffer = await wb.xlsx.writeBuffer();
  return new NextResponse(buffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="Laporan_Keuangan_${namaBulan[bulan]}_${tahun}.xlsx"`,
    },
  });
}
