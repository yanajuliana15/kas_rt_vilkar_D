import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getRole } from "@/lib/auth";

// ---- Pembagian gang (harus sinkron dengan src/components/kas-rt/tagihan-section.tsx) ----
// Kelompok penagihan antar blok sesuai buku tagihan RT; satu kelompok bisa menyambung 2 blok.
const GANG_SECTIONS: { label: string; blok: number; min: number; max: number }[] = [
  { label: "D1/D2", blok: 1, min: 13, max: 27 },
  { label: "D1/D2", blok: 2, min: 1, max: 11 },
  { label: "D3/D4", blok: 3, min: 1, max: 12 },
  { label: "D3/D4", blok: 4, min: 1, max: 12 },
  { label: "D4/D5", blok: 4, min: 13, max: 25 },
  { label: "D4/D5", blok: 5, min: 1, max: 13 },
  { label: "D5/D6", blok: 5, min: 14, max: 27 },
  { label: "D5/D6", blok: 6, min: 1, max: 15 },
  { label: "D6/D7", blok: 6, min: 16, max: 30 },
  { label: "D6/D7", blok: 7, min: 1, max: 16 },
  { label: "D7/D8", blok: 7, min: 17, max: 32 },
  { label: "D7/D8", blok: 8, min: 1, max: 12 },
  { label: "D8/D9", blok: 8, min: 24, max: 35 },
  { label: "D8/D9", blok: 9, min: 1, max: 14 },
  { label: "D10", blok: 10, min: 1, max: 999 },
  { label: "D11", blok: 11, min: 1, max: 999 },
];

// Ambil nomor blok & nomor rumah dari NIK / no. rumah, mis. "D4-12" -> blok 4, rumah 12
function parseBlokRumah(nik?: string | null, rumah?: string | null): { blok: number; rumah: number } | null {
  const s = (nik || "").trim();
  const m = s.match(/^D\s*(\d+)\s*[-/\s]\s*(\d+)$/i); // bentuk "D4-12" / "D4/12" / "D4 12"
  if (m) return { blok: parseInt(m[1], 10), rumah: parseInt(m[2], 10) };
  const b = s.match(/^D\s*(\d+)/i); // NIK "D4..." -> nomor rumah diambil dari kolom no. rumah
  if (b) {
    const h = (rumah || "").match(/(\d+)/);
    if (h) return { blok: parseInt(b[1], 10), rumah: parseInt(h[1], 10) };
    const h2 = s.match(/(\d+)\s*$/); // no. rumah kosong -> pakai angka di ujung NIK
    if (h2) return { blok: parseInt(b[1], 10), rumah: parseInt(h2[1], 10) };
  }
  return null;
}

// Label gang sebuah warga; rumah di luar daftar dikelompokkan per blok (mis. "D8")
function gangOfWarga(w: { nik?: string | null; noRumah?: string | null }): string {
  const p = parseBlokRumah(w.nik, w.noRumah);
  if (!p) return "";
  const sec = GANG_SECTIONS.find((s) => s.blok === p.blok && p.rumah >= s.min && p.rumah <= s.max);
  return sec ? sec.label : `D${p.blok}`;
}

// ---- Potongan iuran ----
// Potongan disimpan sebagai penanda [potongan:X] (X = 0-100) di Keterangan warga,
// jadi tidak perlu kolom/skema database baru. 100 = bebas iuran, 1-99 = diskon, tanpa penanda = bayar penuh.
function potonganDariKeterangan(keterangan?: string | null): number {
  const m = /\[potongan:(\d{1,3})\]/.exec(keterangan || "");
  if (!m) return 0;
  return Math.max(0, Math.min(100, Number(m[1])));
}

function stripPotongan(keterangan?: string | null): string {
  return (keterangan || "").replace(/\s*\[potongan:\d{1,3}\]/g, "").trim();
}

// GET /api/tagihan?year=&month=&jenis=&status=&wargaId=
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const year = searchParams.get("year");
    const month = searchParams.get("month");
    const jenis = searchParams.get("jenis");
    const status = searchParams.get("status");
    const wargaId = searchParams.get("wargaId");

    const where: Record<string, unknown> = {};
    if (year) where.tahun = Number(year);
    if (month) where.bulan = Number(month);
    if (jenis) where.jenisTagihan = jenis;
    if (status) where.status = status;
    if (wargaId) where.wargaId = wargaId;

    const tagihan = await db.tagihan.findMany({
      where,
      orderBy: [{ tahun: "desc" }, { bulan: "desc" }, { createdAt: "desc" }],
      include: { warga: { select: { id: true, namaLengkap: true, nik: true, alias: true, noRumah: true, kepalaKeluarga: true, status: true } } },
    });

    // Statistik
    const totalTagihan = tagihan.length;
    const totalNominal = tagihan.reduce((a, b) => a + b.nominal, 0);
    const lunas = tagihan.filter((t) => t.status === "lunas");
    const belumBayar = tagihan.filter((t) => t.status === "belum_bayar");
    const totalLunas = lunas.reduce((a, b) => a + b.nominal, 0);
    const totalBelum = belumBayar.reduce((a, b) => a + b.nominal, 0);

    // Breakdown per jenis
    const jenisMap = new Map<string, { count: number; nominal: number; lunas: number; belum: number }>();
    tagihan.forEach((t) => {
      const j = t.jenisTagihan;
      if (!jenisMap.has(j))
        jenisMap.set(j, { count: 0, nominal: 0, lunas: 0, belum: 0 });
      const e = jenisMap.get(j)!;
      e.count++;
      e.nominal += t.nominal;
      if (t.status === "lunas") e.lunas += t.nominal;
      else e.belum += t.nominal;
    });
    const perJenis = Array.from(jenisMap.entries()).map(([jenis, v]) => ({
      jenis,
      ...v,
    }));

    return NextResponse.json({
      data: tagihan,
      stats: {
        totalTagihan,
        totalNominal,
        lunasCount: lunas.length,
        belumBayarCount: belumBayar.length,
        totalLunas,
        totalBelum,
        perJenis,
      },
    });
  } catch (e) {
    return NextResponse.json(
      { error: "Gagal mengambil data tagihan", detail: String(e) },
      { status: 500 }
    );
  }
}

// POST /api/tagihan - create single tagihan
// POST /api/tagihan?bulk=true - generate bulk untuk semua warga aktif (atau per gang)
export async function POST(req: NextRequest) {
  try {
    const role = await getRole(req);
    if (role === "warga") {
      return NextResponse.json({ error: "Akses ditolak. Login sebagai admin." }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const bulk = searchParams.get("bulk") === "true";
    const body = await req.json();

    // POST /api/tagihan?bulk_lunas=true — tandai semua tagihan BELUM BAYAR (per gang / semua)
    // sebagai lunas + buat transaksi kas masuk otomatis untuk masing-masing (kas langsung bertambah).
    if (searchParams.get("bulk_lunas") === "true") {
      const { jenisTagihan, bulan, tahun, gang, tanggalBayar } = body;
      if (!jenisTagihan || !bulan || !tahun) {
        return NextResponse.json(
          { error: "jenisTagihan, bulan, tahun wajib diisi" },
          { status: 400 }
        );
      }
      if (gang !== undefined && gang !== null && typeof gang !== "string") {
        return NextResponse.json({ error: "Parameter gang tidak valid" }, { status: 400 });
      }
      const target = await db.tagihan.findMany({
        where: {
          jenisTagihan,
          bulan: Number(bulan),
          tahun: Number(tahun),
          status: "belum_bayar",
          kasTrxId: null,
        },
        include: { warga: { select: { id: true, namaLengkap: true, nik: true, noRumah: true } } },
      });
      const list = gang ? target.filter((t) => gangOfWarga(t.warga) === gang) : target;
      if (list.length === 0) {
        return NextResponse.json({
          success: true,
          message: gang
            ? `Tidak ada tagihan belum bayar untuk Gang ${gang} pada jenis & bulan ini`
            : "Tidak ada tagihan belum bayar untuk jenis & bulan ini",
          created: 0,
          totalKas: 0,
        });
      }
      const bulanNama = [
        "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember",
      ][Number(bulan) - 1];
      const tanggalTrx = tanggalBayar || `${Number(tahun)}-${String(Number(bulan)).padStart(2, "0")}-01`;
      let totalKas = 0;
      for (const t of list) {
        const trx = await db.kasTransaction.create({
          data: {
            tanggal: tanggalTrx,
            jenis: "masuk",
            kategori: t.jenisTagihan,
            jumlah: t.nominal,
            keterangan: `${t.jenisTagihan} ${bulanNama} ${tahun} - ${t.warga.namaLengkap}`,
            wargaId: t.wargaId,
          },
        });
        await db.tagihan.update({
          where: { id: t.id },
          data: { status: "lunas", kasTrxId: trx.id },
        });
        totalKas += t.nominal;
      }
      return NextResponse.json({
        success: true,
        message: `${list.length} tagihan dilunasi${gang ? ` untuk Gang ${gang}` : ""} — kas bertambah Rp${totalKas.toLocaleString("id-ID")}`,
        created: list.length,
        totalKas,
      });
    }

    if (bulk) {
      // Generate massal — semua gang atau satu gang saja (mis. "D3/D4")
      const { jenisTagihan, nominal, bulan, tahun, keterangan, onlyActive = true, status = "belum_bayar", tanggalBayar, gang } = body;
      if (!jenisTagihan || !nominal || !bulan || !tahun) {
        return NextResponse.json(
          { error: "jenisTagihan, nominal, bulan, tahun wajib diisi" },
          { status: 400 }
        );
      }
      if (gang !== undefined && gang !== null && typeof gang !== "string") {
        return NextResponse.json({ error: "Parameter gang tidak valid" }, { status: 400 });
      }
      const finalStatus = status === "lunas" ? "lunas" : "belum_bayar";
      const wargaList = await db.warga.findMany({
        where: onlyActive ? { status: "aktif" } : undefined,
        select: { id: true, namaLengkap: true, nik: true, noRumah: true, keterangan: true },
      });
      // Filter per gang (opsional): cocokkan label gang dari NIK/no. rumah
      const gangList = gang ? wargaList.filter((w) => gangOfWarga(w) === gang) : wargaList;
      if (gang && gangList.length === 0) {
        return NextResponse.json({
          success: true,
          message: `Tidak ada warga aktif di Gang ${gang}`,
          created: 0,
          skipped: 0,
        });
      }
      // Cek duplikat
      const existing = await db.tagihan.findMany({
        where: { jenisTagihan, bulan: Number(bulan), tahun: Number(tahun) },
        select: { wargaId: true },
      });
      const existingSet = new Set(existing.map((e) => e.wargaId));
      const toCreate = gangList.filter((w) => !existingSet.has(w.id));

      // Potongan iuran dari penanda [potongan:X] di Keterangan warga:
      // 100% (bebas iuran, mis. pengurus) -> dilewati, tagihan tidak dibuat; 1-99% -> nominal dikurangi.
      const potonganWarga = (w: { keterangan?: string | null }) => potonganDariKeterangan(w.keterangan);
      const bebasCount = toCreate.filter((w) => potonganWarga(w) >= 100).length;
      const targetList = toCreate.filter((w) => potonganWarga(w) < 100);
      const nominalEfektif = (w: { keterangan?: string | null }) =>
        Math.round((Number(nominal) * (100 - potonganWarga(w))) / 100);
      const ketPotongan = (w: { keterangan?: string | null }) =>
        potonganWarga(w) > 0 ? ` (potongan ${potonganWarga(w)}%)` : "";

      if (toCreate.length === 0) {
        return NextResponse.json({
          success: true,
          message: gang
            ? `Tagihan untuk jenis & bulan ini sudah ada untuk semua warga Gang ${gang}`
            : "Tagihan untuk jenis & bulan ini sudah ada untuk semua warga",
          created: 0,
          skipped: gangList.length,
        });
      }
      if (targetList.length === 0) {
        return NextResponse.json({
          success: true,
          message: `${bebasCount} warga bebas iuran (potongan 100%) — tidak ada tagihan yang perlu dibuat`,
          created: 0,
          skipped: toCreate.length,
        });
      }

      // Jika status lunas, buat kas trx + tagihan satu per satu (untuk link kasTrxId)
      // Jika belum_bayar, pakai createMany (lebih cepat)
      let createdCount = 0;
      if (finalStatus === "lunas") {
        const bulanNama = [
          "Januari", "Februari", "Maret", "April", "Mei", "Juni",
          "Juli", "Agustus", "September", "Oktober", "November", "Desember",
        ][Number(bulan) - 1];
        const tanggalTrx = tanggalBayar || `${tahun}-${String(bulan).padStart(2, "0")}-01`;
        for (const w of targetList) {
          const trx = await db.kasTransaction.create({
            data: {
              tanggal: tanggalTrx,
              jenis: "masuk",
              kategori: jenisTagihan,
              jumlah: nominalEfektif(w),
              keterangan: `${jenisTagihan} ${bulanNama} ${tahun} - ${w.namaLengkap}${ketPotongan(w)}`,
              wargaId: w.id,
            },
          });
          await db.tagihan.create({
            data: {
              wargaId: w.id,
              jenisTagihan,
              nominal: nominalEfektif(w),
              bulan: Number(bulan),
              tahun: Number(tahun),
              status: "lunas",
              keterangan: keterangan ? `${keterangan}${ketPotongan(w)}` : null,
              kasTrxId: trx.id,
            },
          });
          createdCount++;
        }
      } else {
        const result = await db.tagihan.createMany({
          data: targetList.map((w) => ({
            wargaId: w.id,
            jenisTagihan,
            nominal: nominalEfektif(w),
            bulan: Number(bulan),
            tahun: Number(tahun),
            keterangan: keterangan ? `${keterangan}${ketPotongan(w)}` : null,
          })),
        });
        createdCount = result.count;
      }

      return NextResponse.json({
        success: true,
        message: `${createdCount} tagihan berhasil dibuat${gang ? ` untuk Gang ${gang}` : ""} (${finalStatus === "lunas" ? "Sudah Lunas" : "Belum Bayar"})${bebasCount > 0 ? ` · ${bebasCount} warga bebas iuran dilewati` : ""}`,
        created: createdCount,
        skipped: gangList.length - createdCount,
        status: finalStatus,
      });
    }

    // Single create
    const { wargaId, jenisTagihan, nominal, bulan, tahun, keterangan } = body;
    if (!wargaId || !jenisTagihan || !nominal || !bulan || !tahun) {
      return NextResponse.json(
        { error: "wargaId, jenisTagihan, nominal, bulan, tahun wajib diisi" },
        { status: 400 }
      );
    }
    const warga = await db.warga.findUnique({ where: { id: wargaId } });
    if (!warga) {
      return NextResponse.json({ error: "Warga tidak ditemukan" }, { status: 404 });
    }
    // Cek duplikat
    const dup = await db.tagihan.findFirst({
      where: { wargaId, jenisTagihan, bulan: Number(bulan), tahun: Number(tahun) },
    });
    if (dup) {
      return NextResponse.json(
        { error: `Tagihan ${jenisTagihan} untuk ${warga.namaLengkap} bulan ${bulan}/${tahun} sudah ada` },
        { status: 400 }
      );
    }

    const tagihan = await db.tagihan.create({
      data: {
        wargaId,
        jenisTagihan,
        nominal: Number(nominal),
        bulan: Number(bulan),
        tahun: Number(tahun),
        keterangan: keterangan || null,
      },
      include: { warga: { select: { namaLengkap: true, nik: true } } },
    });
    return NextResponse.json({ data: tagihan }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: "Gagal menyimpan tagihan", detail: String(e) },
      { status: 500 }
    );
  }
}

// DELETE /api/tagihan?bulk=true - hapus massal tagihan BELUM BAYAR (semua gang atau per gang)
// Tagihan lunas TIDAK dihapus lewat sini karena pembayarannya sudah tercatat di kas —
// untuk tagihan lunas gunakan "Batalkan Pembayaran" per tagihan di matriks/daftar.
export async function DELETE(req: NextRequest) {
  try {
    const role = await getRole(req);
    if (role === "warga") {
      return NextResponse.json({ error: "Akses ditolak. Login sebagai admin." }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const bulk = searchParams.get("bulk") === "true";
    const body = await req.json();

    if (bulk) {
      // Hapus massal — semua gang atau satu gang saja (mis. "D3/D4")
      const { jenisTagihan, bulan, tahun, gang } = body;
      if (!jenisTagihan || !bulan || !tahun) {
        return NextResponse.json(
          { error: "jenisTagihan, bulan, tahun wajib diisi" },
          { status: 400 }
        );
      }
      if (gang !== undefined && gang !== null && typeof gang !== "string") {
        return NextResponse.json({ error: "Parameter gang tidak valid" }, { status: 400 });
      }
      // Peta warga -> gang. Pakai SEMUA warga (bukan hanya aktif): tagihan lama bisa
      // milik warga yang sudah pindah/meninggal sehingga ikut terbersihkan.
      const wargaList = await db.warga.findMany({
        select: { id: true, nik: true, noRumah: true },
      });
      const gangList = gang ? wargaList.filter((w) => gangOfWarga(w) === gang) : wargaList;
      if (gang && gangList.length === 0) {
        return NextResponse.json({
          success: true,
          message: `Tidak ada warga di Gang ${gang} — tidak ada yang dihapus`,
          deleted: 0,
        });
      }
      // HANYA belum_bayar: yang lunas sudah masuk kas, tidak boleh hilang
      const result = await db.tagihan.deleteMany({
        where: {
          jenisTagihan,
          bulan: Number(bulan),
          tahun: Number(tahun),
          status: "belum_bayar",
          wargaId: { in: gangList.map((w) => w.id) },
        },
      });
      return NextResponse.json({
        success: true,
        message: `${result.count} tagihan belum bayar berhasil dihapus${gang ? ` untuk Gang ${gang}` : ""}`,
        deleted: result.count,
      });
    }

    return NextResponse.json(
      { error: "Untuk hapus satu tagihan gunakan DELETE /api/tagihan/[id]" },
      { status: 400 }
    );
  } catch (e) {
    return NextResponse.json(
      { error: "Gagal menghapus tagihan", detail: String(e) },
      { status: 500 }
    );
  }
}

// PATCH /api/tagihan?potongan=true — atur potongan iuran satu warga.
// Potongan disimpan sebagai penanda [potongan:X] di Keterangan warga (tanpa skema/kolom baru):
// 100 = bebas iuran (dilewati Generate Massal), 1-99 = nominal tagihan dikurangi X%, 0 = bayar penuh.
export async function PATCH(req: NextRequest) {
  try {
    const role = await getRole(req);
    if (role === "warga") {
      return NextResponse.json({ error: "Akses ditolak. Login sebagai admin." }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    if (searchParams.get("potongan") !== "true") {
      return NextResponse.json({ error: "Parameter potongan=true wajib" }, { status: 400 });
    }
    const body = await req.json();
    const { wargaId, potonganPersen } = body;
    if (!wargaId) {
      return NextResponse.json({ error: "wargaId wajib diisi" }, { status: 400 });
    }
    const pot = Math.max(0, Math.min(100, Math.round(Number(potonganPersen) || 0)));
    const warga = await db.warga.findUnique({ where: { id: wargaId } });
    if (!warga) {
      return NextResponse.json({ error: "Warga tidak ditemukan" }, { status: 404 });
    }
    const dasar = stripPotongan(warga.keterangan);
    const keteranganBaru = pot > 0 ? `${dasar ? `${dasar} ` : ""}[potongan:${pot}]` : dasar;
    const updated = await db.warga.update({
      where: { id: wargaId },
      data: { keterangan: keteranganBaru || null },
    });
    return NextResponse.json({
      success: true,
      potonganPersen: pot,
      keterangan: updated.keterangan,
      message:
        pot >= 100
          ? `${warga.namaLengkap} → bebas iuran (potongan 100%)`
          : pot > 0
          ? `${warga.namaLengkap} → potongan ${pot}%`
          : `${warga.namaLengkap} → tanpa potongan (bayar penuh)`,
    });
  } catch (e) {
    return NextResponse.json(
      { error: "Gagal menyimpan potongan", detail: String(e) },
      { status: 500 }
    );
  }
}
