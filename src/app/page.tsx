New Chat
https://github.com/yanajuliana15/kas_rt_vilkar_D  SAYA INGIN MENANBAHKAN WARGA YANG TIDAK BAYAR ATAUPUN ADAPOTONGAN DI SUPERADMIN 

Thought Process
Saya akan membantu Anda menambahkan fitur untuk mencatat warga yang tidak bayar atau ada potongan di panel Superadmin. Pertama, saya perlu melihat struktur repository Anda.

Repositori belum di-clone. Saya akan meng-clone-nya sekarang.

Sekarang saya baca file-file kunci untuk memahami alur tagihan, peran superadmin, dan UI yang ada.

Backend API potongan sudah ada. Sekarang saya periksa bagaimana peran (roles) dan UI-nya — apa yang dilihat superadmin vs admin.

Sekarang saya periksa UI tagihan yang sudah ada — apakah fitur potongan sudah tampil di UI, dan bagaimana navigasi superadmin.

Sekarang saya baca page.tsx untuk memahami struktur navigasi, dan bagian potongan di tagihan-section sebagai acuan.

Saya sudah paham struktur navigasi. Sekarang saya baca bagian potongan yang sudah ada di tagihan-section dan bottom-nav sebagai acuan gaya kode.

Saya sekarang punya gambaran lengkap. Backend potongan ([potongan:X] di keterangan warga + PATCH /api/tagihan?potongan=true) sudah ada, tapi belum ada panel khusus superadmin untuk melihat/mengelola warga yang tidak bayar dan yang berpotongan. Saya susun rencana kerja.


Thought Process
Sekarang saya lihat pola fetch data di tagihan-section untuk meniru gaya yang sama:

Semua pola sudah jelas. Sekarang saya buat komponen baru TidakBayarSection — panel khusus superadmin untuk warga yang tidak/belum bayar dan yang berpotongan:

Sekarang daftarkan tab baru di page.tsx:

MoreSheet otomatis menampilkan tab baru dari navItems — bagus. Sekarang install dependensi untuk typecheck:

Prisma client berhasil dibuat. Sekarang typecheck:

Ada beberapa error — saya perlu memastikan semuanya berasal dari kode lama, bukan perubahan saya. Saya cek daftar lengkap:

File baru saya bebas error. Saya verifikasi error di page.tsx memang sudah ada sebelum perubahan saya:

Kode asli juga punya tepat 5 error yang sama — perubahan saya menambah 0 error baru. Sekarang verifikasi build produksi:

Build produksi sukses. Saya cek cepat output build untuk memastikan tidak ada warning pada file baru:

Sekarang smoke test runtime singkat — jalankan server dan cek halaman utama + API (read-only):

Server jalan, API read-only 200 dengan data asli. Saya matikan server dan cek apakah ada mode dev lokal dengan SQLite untuk pengujian visual tanpa menyentuh database produksi:

Verifikasi kode cukup (build sukses + API OK). Saya tidak menjalankan fitur tulis (PATCH potongan) karena itu akan mengubah data produksi Anda. Sekarang saya commit dan siapkan file hasil:

Sekarang saya buat README instruksi pemakaian & pemasangan:

Sekarang verifikasi final: pastikan patch bisa diterapkan bersih pada clone baru, lalu buat ZIP:


Thought Process
Selesai! Fitur "Warga Tidak Bayar & Potongan" sudah dibuat, diverifikasi, dan siap dipasang ke repository Anda.

Apa yang ditambahkan
Tab baru khusus Superadmin — "Tidak Bayar & Potongan" (tidak terlihat oleh admin biasa maupun warga), berisi:

Tab "Belum Bayar" — daftar warga dengan tagihan berstatus belum bayar, bisa difilter per tahun/bulan/gang + pencarian. Tiap warga menampilkan nomor rumah, gang, rincian tagihan, total tertunggak, tombol Follow-up WhatsApp (pesan penagihan otomatis terisi nama, jenis tagihan, bulan, dan nominal), dan Export CSV untuk Excel.
Tab "Potongan" — cara baru untuk menambahkan warga berpotongan: pilih warga → isi persentase (1–99% = diskon, 100 = bebas iuran dan dilewati otomatis saat Generate Massal, 0 = bayar penuh) → Simpan. Ada filter Berpotongan / Bebas Iuran / Tanpa Potongan.
Kartu statistik — jumlah warga & nominal tertunggak, jumlah tagihan belum bayar, jumlah warga berpotongan, jumlah bebas iuran.
Penyimpanannya memakai mekanisme potongan yang sudah ada di kode Anda (penanda [potongan:X] di Keterangan warga + endpoint PATCH /api/tagihan?potongan=true) — jadi tanpa perubahan database atau dependensi. Catatan: potongan berlaku saat tagihan dibuat (Generate Massal); tagihan lama yang sudah ada tidak berubah otomatis (hapus massal yang belum bayar lalu generate ulang).

Hasil verifikasi
next build produksi: ✓ Compiled successfully
tsc --noEmit: 0 error baru (5 error yang muncul sudah ada di kode asli, dan diabaikan build karena ignoreBuildErrors: true)
Smoke test server: GET / → 200, GET /api/warga dan /api/tagihan → 200 dengan data nyata
Patch diuji diterapkan bersih pada clone baru: OK
Saya tidak menguji tombol Simpan potongan terhadap database produksi Anda agar data tidak berubah
File hasil di download/
kas-rt-fitur-tidak-bayar.zip — semua file di bawah dalam satu paket
README.md — panduan pemakaian + 2 cara pemasangan
fitur-tidak-bayar-potongan.patch — terapkan dengan git apply fitur-tidak-bayar-potongan.patch
tidak-bayar-section.tsx — komponen baru (file baru)
page.tsx — versi terbaru dengan tab terdaftar
Karena saya tidak punya akses push ke GitHub Anda, terapkan lewat patch atau salin file lalu commit & push sendiri (langkah lengkap ada di README). Perubahan juga sudah di-commit di clone lokal di /home/z/my-project/kas_rt_vilkar_D.

Generated files
4
File
kas-rt-fitur-tidak-bayar
· zip
File
tidak-bayar-section
· tsx
File
page
· tsx
File
fitur-tidak-bayar-potongan
· patch
JANGAN TAMBAH FILE TAPI EDIT FILEYANG ADA 

Thought Process
Baik — saya ubah pendekatan: tidak ada file baru, seluruh fitur dimasukkan ke dalam file yang sudah ada (src/app/page.tsx). Saya hapus file baru tadi dan integrasikan panelnya langsung ke page.tsx.

File baru sudah dihapus. Sekarang saya integrasikan seluruh panel ke dalam page.tsx. Pertama, perbarui bagian import:

Sekarang sisipkan seluruh kode panel + helper langsung ke page.tsx, sebelum HomePage:

Panel sekarang berada langsung di page.tsx. Verifikasi typecheck dan build:

File baru hilang, tidak ada referensi tersisa. Saya pastikan error page.tsx masih error lama yang sama (bukan baru):

Error yang sama dengan kode asli (prop isAdmin pada <Dashboard> — sudah ada sebelumnya). Sekarang build produksi + smoke test:

Build sukses dan server OK. Sekarang rapikan history: gabungkan menjadi 1 commit bersih tanpa file baru:

File sudah tidak ada di disk — penghapusannya sudah ter-stage. Saya sesuaikan:

1 commit bersih — hanya page.tsx yang berubah. Sekarang perbarui deliverables di download/ (hapus yang lama, buat yang baru):

Sekarang README baru dengan instruksi pemasangan yang lebih sederhana:

Verifikasi terakhir: patch diterapkan bersih pada clone fresh dari kode asli, lalu buat ZIP:

Selesai — sesuai permintaan Anda: file tambahan sudah dihapus, seluruh fitur kini hanya mengedit file yang sudah ada (src/app/page.tsx).

Yang berubah
File baru tidak-bayar-section.tsx dihapus dari repo (juga dari commit sebelumnya — sekarang history bersih 1 commit).
Seluruh kode panel (komponen TidakBayarSection, helper gang/potongan/WhatsApp) dipindahkan ke dalam src/app/page.tsx, langsung di atas HomePage.
Hasil akhir: hanya 1 file yang berubah — page.tsx (+639 baris, −2), tanpa file baru, tanpa perubahan API/skema database/dependensi.
Fiturnya tetap sama seperti sebelumnya: tab superadmin-only "Tidak Bayar & Potongan" dengan daftar warga belum bayar (filter tahun/bulan/gang, total tertunggak, follow-up WhatsApp, export CSV), pengelolaan potongan (1–99% diskon, 100% = bebas iuran yang dilewati otomatis saat Generate Massal), dan kartu statistik.

Verifikasi ulang
next build produksi: ✓ Compiled successfully
tsc --noEmit: 0 error baru (5 error yang muncul sudah ada di kode asli Anda)
Smoke test server: GET / → 200, GET /api/tagihan → 200
Patch diuji git apply --check pada clone fresh dari kode asli: bersih
File di download/
kas-rt-fitur-tidak-bayar.zip — paket lengkap (3 file di bawah)
page.tsx — cara paling simpel: ganti seluruh isi src/app/page.tsx Anda dengan file ini (edit langsung di GitHub → ikon pensil → paste → commit)
fitur-tidak-bayar-potongan.patch — alternatif via git apply
README.md — panduan pemakaian + 3 cara pemasangan (termasuk 6 titik edit manual bila terjadi konflik)
Perubahan juga sudah ter-commit di clone lokal /home/z/my-project/kas_rt_vilkar_D. Karena saya tidak punya akses push ke GitHub Anda, silakan terapkan lewat salah satu cara di atas, lalu deploy akan rebuild otomatis.

Generated files
3
File
kas-rt-fitur-tidak-bayar
· zip
File
page
· tsx
File
fitur-tidak-bayar-potongan
· patch
JADI SAYA HARUS EDIT FILE YANG MANA 

Thought Process
Hanya 1 file: src/app/page.tsx

Langkah di GitHub
Buka repo Anda → masuk ke folder src → app → klik file page.tsx
Klik ikon pensil (Edit this file) di kanan atas
Klik di dalam kotak kode → Ctrl+A (pilih semua) → Delete → paste seluruh isi file page.tsx yang saya berikan
Klik Commit changes
Selesai. Tidak perlu edit file lain, tidak perlu file baru, tidak perlu ubah API atau database. Setelah commit, Vercel/deploy Anda otomatis rebuild.

Login sebagai superadmin → akan muncul tab baru "Tidak Bayar & Potongan" (di HP: tombol Lainnya) untuk melihat warga belum bayar dan mengatur potongan/bebas iuran.

Cara alternatif kalau lebih nyaman lewat terminal: git apply fitur-tidak-bayar-potongan.patch (ada di folder yang sama) — hasilnya sama, tetap hanya page.tsx yang berubah.

Send a Message


Connect IM

GLM-5.3-Flash
Max

"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import {
  LayoutDashboard,
  Users,
  Wallet,
  Paperclip,
  Target,
  Home,
  Database,
  Sun,
  Moon,
  Download,
  Sparkles,
  TrendingUp,
  Receipt,
  HandCoins,
  UserCheck,
  UsersRound,
  KeyRound,
  BadgePercent,
  UserX,
  Percent,
  RefreshCw,
  Loader2,
  Search,
  MessageCircle,
  FileDown,
  CircleOff,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useTheme } from "next-themes";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dashboard } from "@/components/kas-rt/dashboard";
import { WargaSection } from "@/components/kas-rt/warga-section";
import { KasSection } from "@/components/kas-rt/kas-section";
import { TagihanSection } from "@/components/kas-rt/tagihan-section";
import { BerkasSection } from "@/components/kas-rt/berkas-section";
import { DokumentasiSection } from "@/components/kas-rt/dokumentasi-section";
import { PeminjamanSection } from "@/components/kas-rt/peminjaman-section";
import { SessionsSection } from "@/components/kas-rt/sessions-section";
import { StrukturSection } from "@/components/kas-rt/struktur-section";
import { UsersSection } from "@/components/kas-rt/users-section";
import { authFetch } from "@/lib/api-client";
import { formatRupiah, type Tagihan, type Warga } from "@/lib/kas";
import { AuthButton } from "@/components/kas-rt/auth-button";
import { RoleBanner } from "@/components/kas-rt/role-banner";
import { BottomNav } from "@/components/kas-rt/bottom-nav";
import { MoreSheet } from "@/components/kas-rt/more-sheet";
import { useAuth } from "@/hooks/use-auth";
import { ServiceWorkerRegister } from "@/components/sw-register";

// ============================================================
// Panel Superadmin: Warga Tidak Bayar & Potongan Iuran
// (didefinisikan langsung di file ini — tanpa file komponen terpisah)
// - Daftar warga yang BELUM BAYAR tagihan (per bulan/tahun) + tombol follow-up WhatsApp
// - Kelola potongan iuran warga (1-99% = diskon, 100% = bebas iuran)
//   Potongan tersimpan sebagai penanda [potongan:X] di Keterangan warga
//   (sinkron dengan src/app/api/tagihan/route.ts — PATCH ?potongan=true)
// ============================================================

const BULAN_LABEL = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Ags", "Sep", "Okt", "Nov", "Des"];
const BULAN_NAMA = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

// ---- Pembagian gang (harus sinkron dengan api/tagihan/route.ts) ----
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
  { label: "D7/D8", blok: 8, min: 24, max: 35 },
  { label: "D7/D8", blok: 9, min: 1, max: 14 },
  { label: "D10", blok: 10, min: 1, max: 999 },
  { label: "D11", blok: 11, min: 1, max: 999 },
];

function parseBlokRumah(nik?: string | null, rumah?: string | null): { blok: number; rumah: number } | null {
  const s = (nik || "").trim();
  const m = s.match(/^D\s*(\d+)\s*[-/\s]\s*(\d+)$/i);
  if (m) return { blok: parseInt(m[1], 10), rumah: parseInt(m[2], 10) };
  const b = s.match(/^D\s*(\d+)/i);
  if (b) {
    const h = (rumah || "").match(/(\d+)/);
    if (h) return { blok: parseInt(b[1], 10), rumah: parseInt(h[1], 10) };
    const h2 = s.match(/(\d+)\s*$/);
    if (h2) return { blok: parseInt(b[1], 10), rumah: parseInt(h2[1], 10) };
  }
  return null;
}

function gangOf(warga?: { nik?: string | null; noRumah?: string | null } | null): string {
  if (!warga) return "";
  const p = parseBlokRumah(warga.nik, warga.noRumah);
  if (!p) return "";
  const sec = GANG_SECTIONS.find((s) => s.blok === p.blok && p.rumah >= s.min && p.rumah <= s.max);
  return sec ? sec.label : `D${p.blok}`;
}

// Potongan iuran: penanda [potongan:X] di Keterangan warga (sinkron dengan api/tagihan/route.ts)
function potonganOf(w: { keterangan?: string | null }): number {
  const m = /\[potongan:(\d{1,3})\]/.exec(w.keterangan || "");
  if (!m) return 0;
  return Math.max(0, Math.min(100, Number(m[1])));
}

// Nomor HP lokal (08xx / 8xx) -> format internasional wa.me (628xx)
function waNumber(noHp?: string | null): string | null {
  const digits = (noHp || "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

interface RekapWarga {
  warga: Warga;
  potongan: number;
  gang: string;
  belum: Tagihan[];
  totalBelum: number;
}

function TidakBayarSection() {
  const { toast } = useToast();
  const [wargaList, setWargaList] = useState<Warga[]>([]);
  const [tagihanList, setTagihanList] = useState<Tagihan[]>([]);
  const [loading, setLoading] = useState(true);

  const now = new Date();
  const [year, setYear] = useState<number>(now.getFullYear());
  const [filterBulan, setFilterBulan] = useState<string>(String(now.getMonth() + 1));
  const [filterGang, setFilterGang] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [innerTab, setInnerTab] = useState<string>("belum");
  const [potFilter, setPotFilter] = useState<string>("all");

  // Kelola potongan (mirip dialog di tagihan-section)
  const [potonganDraft, setPotonganDraft] = useState<Record<string, string>>({});
  const [potonganSavingId, setPotonganSavingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const years = useMemo(() => {
    const y: number[] = [];
    for (let i = 0; i < 5; i++) y.push(now.getFullYear() - i);
    return y;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchData = useCallback(() => {
    setLoading(true);
    Promise.all([
      fetch("/api/warga").then((r) => r.json()),
      fetch(`/api/tagihan?year=${year}`).then((r) => r.json()),
    ])
      .then(([wj, tj]) => {
        setWargaList(wj.data || []);
        setTagihanList(tj.data || []);
      })
      .catch(() => {
        toast({ title: "Gagal memuat data", description: "Coba muat ulang halaman", variant: "destructive" });
      })
      .finally(() => setLoading(false));
  }, [year, toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ---- Rekap per warga: potongan + daftar tagihan belum bayar (sesuai filter bulan) ----
  const rekap: RekapWarga[] = useMemo(() => {
    const byWarga = new Map<string, Tagihan[]>();
    tagihanList.forEach((t) => {
      if (t.status !== "belum_bayar") return;
      if (filterBulan !== "all" && t.bulan !== Number(filterBulan)) return;
      const arr = byWarga.get(t.wargaId) || [];
      arr.push(t);
      byWarga.set(t.wargaId, arr);
    });
    return wargaList
      .map((w) => {
        const belum = (byWarga.get(w.id) || []).sort((a, b) => a.bulan - b.bulan || a.jenisTagihan.localeCompare(b.jenisTagihan));
        return {
          warga: w,
          potongan: potonganOf(w),
          gang: gangOf(w),
          belum,
          totalBelum: belum.reduce((a, b) => a + b.nominal, 0),
        };
      })
      .sort((a, b) => {
        const g = a.gang.localeCompare(b.gang);
        if (g !== 0) return g;
        const pa = parseBlokRumah(a.warga.nik, a.warga.noRumah);
        const pb = parseBlokRumah(b.warga.nik, b.warga.noRumah);
        if (pa && pb && pa.rumah !== pb.rumah) return pa.rumah - pb.rumah;
        return a.warga.namaLengkap.localeCompare(b.warga.namaLengkap);
      });
  }, [wargaList, tagihanList, filterBulan]);

  const gangOptions = useMemo(() => {
    const set = new Set<string>();
    wargaList.forEach((w) => {
      const g = gangOf(w);
      if (g) set.add(g);
    });
    return Array.from(set).sort();
  }, [wargaList]);

  // ---- Statistik ringkasan ----
  const stats = useMemo(() => {
    const belumWarga = rekap.filter((r) => r.belum.length > 0);
    return {
      wargaBelum: belumWarga.length,
      tagihanBelum: belumWarga.reduce((a, r) => a + r.belum.length, 0),
      nominalBelum: belumWarga.reduce((a, r) => a + r.totalBelum, 0),
      berpotongan: wargaList.filter((w) => {
        const p = potonganOf(w);
        return p > 0 && p < 100;
      }).length,
      bebas: wargaList.filter((w) => potonganOf(w) >= 100).length,
    };
  }, [rekap, wargaList]);

  const filteredRekap = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rekap.filter((r) => {
      if (filterGang !== "all" && r.gang !== filterGang) return false;
      if (!q) return true;
      return (
        r.warga.namaLengkap.toLowerCase().includes(q) ||
        (r.warga.nik || "").toLowerCase().includes(q) ||
        (r.warga.noRumah || "").toLowerCase().includes(q) ||
        r.gang.toLowerCase().includes(q)
      );
    });
  }, [rekap, search, filterGang]);

  const belumList = useMemo(() => filteredRekap.filter((r) => r.belum.length > 0), [filteredRekap]);

  const potonganList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rekap
      .filter((r) => {
        if (filterGang !== "all" && r.gang !== filterGang) return false;
        if (potFilter === "berpotongan" && !(r.potongan > 0 && r.potongan < 100)) return false;
        if (potFilter === "bebas" && r.potongan < 100) return false;
        if (potFilter === "tanpa" && r.potongan > 0) return false;
        if (!q) return true;
        return (
          r.warga.namaLengkap.toLowerCase().includes(q) ||
          (r.warga.nik || "").toLowerCase().includes(q) ||
          (r.warga.noRumah || "").toLowerCase().includes(q) ||
          r.gang.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.potongan - a.potongan || a.warga.namaLengkap.localeCompare(b.warga.namaLengkap));
  }, [rekap, search, filterGang, potFilter]);

  // ---- Simpan potongan satu warga (PATCH /api/tagihan?potongan=true) ----
  async function simpanPotongan(r: RekapWarga) {
    const raw = potonganDraft[r.warga.id] ?? String(r.potongan);
    const pot = Math.max(0, Math.min(100, Math.round(Number(raw) || 0)));
    if (isNaN(Number(raw))) {
      toast({ title: "Input tidak valid", description: "Masukkan angka 0-100", variant: "destructive" });
      return;
    }
    setPotonganSavingId(r.warga.id);
    try {
      const res = await authFetch("/api/tagihan?potongan=true", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wargaId: r.warga.id, potonganPersen: pot }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menyimpan potongan");
      // Update keterangan warga di list lokal supaya UI langsung berubah
      setWargaList((prev) =>
        prev.map((w) => (w.id === r.warga.id ? { ...w, keterangan: json.keterangan ?? null } : w))
      );
      setPotonganDraft((prev) => ({ ...prev, [r.warga.id]: String(pot) }));
      toast({ title: "Potongan tersimpan", description: json.message || `${r.warga.namaLengkap} → potongan ${pot}%` });
    } catch (err) {
      toast({
        title: "Gagal menyimpan potongan",
        description: err instanceof Error ? err.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setPotonganSavingId(null);
    }
  }

  // ---- Link follow-up WhatsApp ----
  function waLink(r: RekapWarga): string | null {
    const num = waNumber(r.warga.noHp);
    if (!num) return null;
    const jenisList = r.belum.map((t) => `${t.jenisTagihan} ${BULAN_NAMA[t.bulan - 1]}`).join(", ");
    const nama = r.warga.alias || r.warga.namaLengkap;
    const text =
      `Halo Bpk/Ibu ${nama}, kami dari pengurus RT Vilkar Kosambi Blok D. ` +
      `Tagihan ${jenisList} ${year} sebesar ${formatRupiah(r.totalBelum)} tercatat belum dibayarkan. ` +
      `Mohon bisa diselesaikan. Terima kasih 🙏`;
    return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
  }

  // ---- Export CSV daftar belum bayar ----
  function exportCSV() {
    const rows: string[][] = [];
    belumList.forEach((r) => {
      r.belum.forEach((t) => {
        rows.push([
          r.warga.namaLengkap,
          r.warga.nik,
          r.gang,
          r.warga.noRumah || "",
          r.warga.noHp || "",
          r.potongan > 0 ? `${r.potongan}%` : "",
          t.jenisTagihan,
          BULAN_NAMA[t.bulan - 1],
          String(t.tahun),
          String(t.nominal),
          formatRupiah(t.nominal),
        ]);
      });
    });
    if (rows.length === 0) {
      toast({ title: "Tidak ada data", description: "Tidak ada tagihan belum bayar pada filter ini" });
      return;
    }
    const header = ["Nama", "NIK", "Gang", "No Rumah", "No HP", "Potongan", "Jenis Tagihan", "Bulan", "Tahun", "Nominal", "Nominal (Rp)"];
    const csv =
      "\uFEFF" +
      [header, ...rows].map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `warga-belum-bayar-${year}${filterBulan !== "all" ? `-${filterBulan}` : ""}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleExport() {
    setExporting(true);
    try {
      exportCSV();
    } finally {
      setExporting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header + filter periode */}
      <Card className="border-0 shadow-lg">
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-red-600 shadow-md">
                <UserX className="h-5 w-5 text-white" />
              </div>
              <div className="min-w-0">
                <h2 className="font-bold text-base sm:text-lg leading-tight">Warga Tidak Bayar & Potongan</h2>
                <p className="text-xs text-muted-foreground">
                  Pantau tunggakan iuran dan atur potongan / bebas iuran warga
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={fetchData} className="gap-1.5 shrink-0">
              <RefreshCw className="h-3.5 w-3.5" /> Muat Ulang
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Tahun</label>
              <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {years.map((y) => (
                    <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Bulan</label>
              <Select value={filterBulan} onValueChange={setFilterBulan}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Sepanjang Tahun</SelectItem>
                  {BULAN_NAMA.map((b, i) => (
                    <SelectItem key={i + 1} value={String(i + 1)}>{b}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Gang</label>
              <Select value={filterGang} onValueChange={setFilterGang}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Gang</SelectItem>
                  {gangOptions.map((g) => (
                    <SelectItem key={g} value={g}>{g}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 col-span-2">
              <label className="text-xs text-muted-foreground">Cari</label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Nama / NIK / no. rumah..."
                  className="h-9 pl-8"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Kartu statistik */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border-0 shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
              <UserX className="h-3.5 w-3.5 text-rose-500" /> Warga Belum Bayar
            </div>
            <p className="text-2xl font-bold text-rose-600">{stats.wargaBelum}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">{formatRupiah(stats.nominalBelum)} tertunggak</p>
          </CardContent>
        </Card>
        <Card className="border-0 shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
              <Wallet className="h-3.5 w-3.5 text-amber-500" /> Tagihan Belum Bayar
            </div>
            <p className="text-2xl font-bold text-amber-600">{stats.tagihanBelum}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {filterBulan === "all" ? "sepanjang tahun" : BULAN_NAMA[Number(filterBulan) - 1]} {year}
            </p>
          </CardContent>
        </Card>
        <Card className="border-0 shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
              <BadgePercent className="h-3.5 w-3.5 text-violet-500" /> Warga Berpotongan
            </div>
            <p className="text-2xl font-bold text-violet-600">{stats.berpotongan}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">potongan 1–99%</p>
          </CardContent>
        </Card>
        <Card className="border-0 shadow-md">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
              <CircleOff className="h-3.5 w-3.5 text-slate-500" /> Bebas Iuran
            </div>
            <p className="text-2xl font-bold text-slate-600">{stats.bebas}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">potongan 100% (mis. pengurus)</p>
          </CardContent>
        </Card>
      </div>

      {/* Tab isi */}
      <Tabs value={innerTab} onValueChange={setInnerTab}>
        <TabsList className="grid w-full grid-cols-2 h-auto p-1">
          <TabsTrigger value="belum" className="gap-1.5 data-[state=active]:bg-rose-500 data-[state=active]:text-white">
            <UserX className="h-4 w-4" />
            Belum Bayar ({belumList.length})
          </TabsTrigger>
          <TabsTrigger value="potongan" className="gap-1.5 data-[state=active]:bg-violet-500 data-[state=active]:text-white">
            <Percent className="h-4 w-4" />
            Potongan ({potonganList.length})
          </TabsTrigger>
        </TabsList>

        {/* ===== Tab: Belum Bayar ===== */}
        <TabsContent value="belum" className="mt-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {belumList.length} warga dengan {stats.tagihanBelum} tagihan belum dibayar
              {filterBulan !== "all" ? ` (${BULAN_NAMA[Number(filterBulan) - 1]} ${year})` : ` (tahun ${year})`}
            </p>
            <Button variant="outline" size="sm" onClick={handleExport} disabled={exporting || belumList.length === 0} className="gap-1.5 shrink-0">
              {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">Export CSV</span><span className="sm:hidden">CSV</span>
            </Button>
          </div>

          {belumList.length === 0 ? (
            <Card className="border-0 shadow-md">
              <CardContent className="py-12 text-center">
                <Users className="h-10 w-10 mx-auto text-emerald-400 mb-3" />
                <p className="font-medium">Tidak ada warga yang belum bayar 🎉</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Semua tagihan pada filter ini sudah lunas.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {belumList.map((r) => {
                const wa = waLink(r);
                return (
                  <Card key={r.warga.id} className="border-0 shadow-md">
                    <CardContent className="p-3.5 sm:p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate">
                            {r.warga.namaLengkap}
                            {r.warga.status !== "aktif" && (
                              <span className="ml-1.5 text-[10px] text-muted-foreground">(nonaktif)</span>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {r.warga.noRumah || r.warga.nik}
                            {r.warga.alias && r.warga.alias !== r.warga.namaLengkap ? ` · ${r.warga.alias}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {r.gang && <Badge variant="outline" className="text-[10px]">Gang {r.gang}</Badge>}
                          {r.potongan >= 100 ? (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500 text-white">BEBAS</span>
                          ) : r.potongan > 0 ? (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-amber-500 text-amber-600">{r.potongan}%</span>
                          ) : null}
                          <Badge variant="destructive" className="text-xs font-bold">{formatRupiah(r.totalBelum)}</Badge>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {r.belum.map((t) => (
                          <span
                            key={t.id}
                            className="text-[11px] px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900"
                          >
                            {t.jenisTagihan} · {BULAN_LABEL[t.bulan - 1]} · {formatRupiah(t.nominal)}
                          </span>
                        ))}
                      </div>

                      {wa && (
                        <a
                          href={wa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 hover:text-emerald-700 hover:underline"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Follow-up WhatsApp ({r.warga.noHp})
                        </a>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* ===== Tab: Potongan ===== */}
        <TabsContent value="potongan" className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground max-w-md">
              Isi persentase lalu simpan: <b>100</b> = bebas iuran (dilewati saat Generate Massal),{" "}
              <b>1–99</b> = nominal tagihan dikurangi, <b>0</b> = bayar penuh / hapus potongan.
            </p>
            <Select value={potFilter} onValueChange={setPotFilter}>
              <SelectTrigger className="h-9 w-[170px] shrink-0"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Warga</SelectItem>
                <SelectItem value="berpotongan">Berpotongan (1–99%)</SelectItem>
                <SelectItem value="bebas">Bebas Iuran (100%)</SelectItem>
                <SelectItem value="tanpa">Tanpa Potongan</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {potonganList.length === 0 ? (
            <Card className="border-0 shadow-md">
              <CardContent className="py-12 text-center">
                <Percent className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" />
                <p className="font-medium">Tidak ada warga pada filter ini</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Ganti filter atau pilih &quot;Semua Warga&quot; untuk mengatur potongan.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="rounded-xl border bg-card divide-y shadow-sm">
              {potonganList.map((r) => {
                const p0 = r.potongan;
                return (
                  <div key={r.warga.id} className="flex items-center gap-2 px-3 py-2.5 flex-wrap">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">
                        {r.warga.namaLengkap}
                        {r.warga.status !== "aktif" && (
                          <span className="ml-1 text-xs text-muted-foreground">(nonaktif)</span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {r.warga.noRumah || r.warga.nik}
                        {r.gang ? ` · Gang ${r.gang}` : ""}
                      </p>
                    </div>
                    {p0 >= 100 ? (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500 text-white shrink-0">BEBAS</span>
                    ) : p0 > 0 ? (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-amber-500 text-amber-600 shrink-0">{p0}%</span>
                    ) : null}
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      className="w-20 h-8 text-sm shrink-0"
                      aria-label={`Potongan ${r.warga.namaLengkap} (%)`}
                      value={potonganDraft[r.warga.id] ?? String(p0)}
                      onChange={(e) => setPotonganDraft((prev) => ({ ...prev, [r.warga.id]: e.target.value }))}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 px-2 text-xs shrink-0"
                      disabled={potonganSavingId === r.warga.id}
                      onClick={() => simpanPotongan(r)}
                    >
                      {potonganSavingId === r.warga.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Simpan"}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function HomePage() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [refreshKey, setRefreshKey] = useState(0);
  const [seedOpen, setSeedOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [mounted, setMounted] = useState(false);
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const { isAdmin, isGuest, isSuperadmin, role, logout } = useAuth();

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    if (tab && ["dashboard", "warga", "kas", "tagihan", "peminjaman", "berkas", "dokumentasi", "tidakbayar"].includes(tab)) {
      setActiveTab(tab);
    }
    // Toast untuk login/logout success setelah reload
    if (params.get("login") === "success") {
      const role = sessionStorage.getItem("loginSuccess") || "admin";
      sessionStorage.removeItem("loginSuccess");
      setTimeout(() => {
        toast({
          title: "✅ Login berhasil!",
          description: role === "superadmin" ? "Mode Superadmin aktif — akses penuh." : "Mode Admin aktif — bisa input & kelola data.",
        });
      }, 500);
      // Clean URL
      window.history.replaceState({}, "", window.location.pathname);
    }
    if (params.get("logout") === "success") {
      setTimeout(() => {
        toast({ title: "Logout berhasil", description: "Anda keluar dari mode admin" });
      }, 500);
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const refreshDashboard = useCallback(() => setRefreshKey((k) => k + 1), []);

  // Auto-switch ke Data Warga saat login (admin/superadmin)
  const prevIsAdmin = useRef(isAdmin);
  useEffect(() => {
    if (!prevIsAdmin.current && isAdmin) {
      setActiveTab("warga");
    }
    prevIsAdmin.current = isAdmin;
  }, [isAdmin]);

  // Fallback ke dashboard jika active tab admin-only/superadmin-only tapi user tidak punya akses
  useEffect(() => {
    const adminOnlyTabs = ["warga", "tagihan", "peminjaman", "berkas"];
    const superadminOnlyTabs = ["sessions", "users", "tidakbayar"];
    if ((adminOnlyTabs.includes(activeTab) && !isAdmin) || (superadminOnlyTabs.includes(activeTab) && !isSuperadmin)) {
      if (role !== "loading") setActiveTab("dashboard");
    }
  }, [isAdmin, isSuperadmin, role, activeTab]);

  async function handleInstall() {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === "accepted") {
      toast({ title: "Aplikasi terinstall", description: "Kas Vilkar Kosambi Blok D siap dipakai dari home screen" });
    }
    setInstallPrompt(null);
  }

  async function handleResetData() {
    setResetting(true);
    try {
      const res = await fetch("/api/reset-data", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal reset");
      toast({
        title: "Data direset",
        description: "Semua data dihapus. Hanya akun superadmin tersisa (superadmin/super123). Halaman akan reload...",
      });
      setResetOpen(false);
      // Reload setelah 1.5 detik
      setTimeout(() => {
        window.location.href = window.location.pathname + "?reset=success&_t=" + Date.now();
      }, 1500);
    } catch (err) {
      toast({
        title: "Gagal reset",
        description: err instanceof Error ? err.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setResetting(false);
    }
  }

  async function handleSeed() {
    setSeeding(true);
    try {
      const res = await fetch("/api/seed", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal muat data contoh");
      toast({
        title: "Data contoh dimuat",
        description: `${json.warga} warga, ${json.transaksi} transaksi, ${json.tagihan} tagihan, ${json.peminjaman} peminjaman, ${json.dokumentasi} dokumentasi`,
      });
      refreshDashboard();
      setSeedOpen(false);
    } catch (err) {
      toast({
        title: "Gagal",
        description: err instanceof Error ? err.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setSeeding(false);
    }
  }

  const allNavItems = [
    { value: "dashboard", label: "Dashboard", icon: LayoutDashboard, color: "from-teal-500 to-emerald-500", adminOnly: false, superadminOnly: false },
    { value: "struktur", label: "Struktur", icon: UsersRound, color: "from-amber-500 to-orange-600", adminOnly: false, superadminOnly: false },
    { value: "warga", label: "Data Warga", icon: Users, color: "from-cyan-500 to-blue-500", adminOnly: true, superadminOnly: false },
    { value: "kas", label: "Kas Vilkar", icon: Wallet, color: "from-emerald-500 to-green-600", adminOnly: false, superadminOnly: false },
    { value: "tagihan", label: "Tagihan Warga", icon: Receipt, color: "from-violet-500 to-purple-600", adminOnly: true, superadminOnly: false },
    { value: "peminjaman", label: "Peminjaman", icon: HandCoins, color: "from-rose-500 to-red-600", adminOnly: true, superadminOnly: false },
    { value: "berkas", label: "Berkas", icon: Paperclip, color: "from-amber-500 to-orange-500", adminOnly: true, superadminOnly: false },
    { value: "dokumentasi", label: "Dokumentasi", icon: Target, color: "from-rose-500 to-pink-500", adminOnly: false, superadminOnly: false },
    { value: "sessions", label: "Pengguna Login", icon: UserCheck, color: "from-purple-500 to-fuchsia-600", adminOnly: false, superadminOnly: true },
    { value: "users", label: "Kelola Login", icon: KeyRound, color: "from-fuchsia-500 to-pink-600", adminOnly: false, superadminOnly: true },
    { value: "tidakbayar", label: "Tidak Bayar & Potongan", icon: BadgePercent, color: "from-rose-500 to-red-600", adminOnly: false, superadminOnly: true },
  ];

  const navItems = useMemo(
    () => allNavItems.filter((item) => {
      if (item.superadminOnly) return isSuperadmin;
      if (item.adminOnly) return isAdmin;
      return true;
    }),
    [isAdmin, isSuperadmin]
  );

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-slate-50 via-teal-50/30 to-emerald-50/40 dark:from-slate-950 dark:via-slate-900 dark:to-teal-950/30">
      <ServiceWorkerRegister />

      {/* Hero Header with gradient */}
      <header className="sticky top-0 z-40">
        <div
          className={`absolute inset-0 animated-gradient ${
            isAdmin
              ? "bg-gradient-to-r from-teal-600 via-emerald-600 to-cyan-600"
              : "bg-gradient-to-r from-slate-700 via-teal-700 to-cyan-800"
          }`}
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.15),transparent_60%)]" />
        <div className="relative container mx-auto px-4">
          <div className="flex h-14 sm:h-16 items-center justify-between text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 200, damping: 15 }}
                className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-md ring-1 ring-white/30 shadow-lg"
              >
                <Home className="h-4 w-4 sm:h-5 sm:w-5" />
              </motion.div>
              <div className="min-w-0">
                <h1 className="font-bold text-sm sm:text-lg leading-tight flex items-center gap-2 truncate">
                  <span className="truncate">Vilkar Kosambi Blok D</span>
                  <Badge className="hidden sm:inline-flex bg-white/20 text-white border-white/30 hover:bg-white/30 text-[10px] px-1.5 py-0">
                    <Sparkles className="h-2.5 w-2.5 mr-0.5" /> v3.0
                  </Badge>
                </h1>
                <p className="text-[11px] sm:text-xs text-white/80 hidden sm:block">
                  Sistem Pengelolaan Keuangan & Data Warga
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {/* Desktop-only buttons */}
              {installPrompt && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleInstall}
                  className="hidden sm:inline-flex gap-1.5 bg-white/20 text-white border-white/30 hover:bg-white/30 backdrop-blur-md"
                >
                  <Download className="h-4 w-4" />
                  <span>Install App</span>
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="hidden sm:inline-flex text-white hover:bg-white/20"
                aria-label="Toggle theme"
              >
                {mounted && theme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </Button>
              <AuthButton />
              {isSuperadmin && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => { setSeedOpen(true); }}
                  className="hidden sm:inline-flex gap-1.5 text-white hover:bg-white/20"
                  title="Muat data contoh untuk demo"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Data Contoh</span>
                </Button>
              )}
              {isSuperadmin && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setResetOpen(true)}
                  className="hidden sm:inline-flex gap-1.5 text-white hover:bg-white/20"
                >
                  <Database className="h-4 w-4" />
                  <span>Reset Data</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Tab Navigation - glass effect (desktop only on mobile pakai BottomNav) */}
      <nav className="sticky top-14 sm:top-16 z-30 glass border-b border-border/40">
        <div className="container mx-auto px-4">
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="hidden md:flex h-auto p-1.5 bg-transparent w-full justify-start gap-1 flex-wrap">
              {navItems.map((item) => (
                <TabsTrigger
                  key={item.value}
                  value={item.value}
                  className="gap-2 data-[state=active]:bg-gradient-to-r data-[state=active]:from-teal-500 data-[state=active]:to-emerald-500 data-[state=active]:text-white data-[state=active]:shadow-md transition-all"
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </TabsTrigger>
              ))}
            </TabsList>

            {/* Mobile: hanya judul tab aktif + RoleBanner (tab nav ada di BottomNav) */}
            <div className="md:hidden py-2.5">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  {(() => {
                    const active = navItems.find((n) => n.value === activeTab);
                    if (!active) return null;
                    const Icon = active.icon;
                    return (
                      <>
                        <div className={`flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br ${active.color} shadow-sm`}>
                          <Icon className="h-4 w-4 text-white" />
                        </div>
                        <span className="font-semibold text-sm">{active.label}</span>
                      </>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Content with animation */}
            <div className="py-4 sm:py-6">
              <div className="mb-4">
                <RoleBanner />
              </div>
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  <TabsContent value="dashboard" className="mt-0 focus-visible:outline-none">
                    <Dashboard refreshKey={refreshKey} isAdmin={isAdmin} />
                  </TabsContent>
                  <TabsContent value="struktur" className="mt-0 focus-visible:outline-none">
                    <StrukturSection isAdmin={isAdmin} />
                  </TabsContent>
                  {isAdmin && (
                    <TabsContent value="warga" className="mt-0 focus-visible:outline-none">
                      <WargaSection isAdmin={isAdmin} />
                    </TabsContent>
                  )}
                  <TabsContent value="kas" className="mt-0 focus-visible:outline-none">
                    <KasSection onRefresh={refreshDashboard} isAdmin={isAdmin} />
                  </TabsContent>
                  {isAdmin && (
                    <TabsContent value="tagihan" className="mt-0 focus-visible:outline-none">
                      <TagihanSection onRefresh={refreshDashboard} />
                    </TabsContent>
                  )}
                  {isAdmin && (
                    <TabsContent value="peminjaman" className="mt-0 focus-visible:outline-none">
                      <PeminjamanSection />
                    </TabsContent>
                  )}
                  {isAdmin && (
                    <TabsContent value="berkas" className="mt-0 focus-visible:outline-none">
                      <BerkasSection />
                    </TabsContent>
                  )}
                  <TabsContent value="dokumentasi" className="mt-0 focus-visible:outline-none">
                    <DokumentasiSection isAdmin={isAdmin} />
                  </TabsContent>
                  {isSuperadmin && (
                    <TabsContent value="sessions" className="mt-0 focus-visible:outline-none">
                      <SessionsSection />
                    </TabsContent>
                  )}
                  {isSuperadmin && (
                    <TabsContent value="users" className="mt-0 focus-visible:outline-none">
                      <UsersSection />
                    </TabsContent>
                  )}
                  {isSuperadmin && (
                    <TabsContent value="tidakbayar" className="mt-0 focus-visible:outline-none">
                      <TidakBayarSection />
                    </TabsContent>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </Tabs>
        </div>
      </nav>

      {/* Bottom Navigation (mobile only) - ala aplikasi Dana */}
      <BottomNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onMoreClick={() => setMoreOpen(true)}
        navItems={navItems}
        isMoreOpen={moreOpen}
      />

      {/* More Sheet (mobile only) - bottom sheet ala Dana */}
      <MoreSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        navItems={navItems}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        theme={theme}
        onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
        installPrompt={installPrompt}
        onInstall={handleInstall}
        isAdmin={isAdmin}
        isSuperadmin={isSuperadmin}
        onSeed={() => setSeedOpen(true)}
        onReset={() => setResetOpen(true)}
        onLogout={logout}
      />
      {/* Footer */}
      <footer className="mt-auto border-t bg-gradient-to-r from-slate-900 to-teal-950 text-slate-300">
        <div className="container mx-auto px-4 py-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-teal-500 to-emerald-600">
                <Home className="h-3.5 w-3.5 text-white" />
              </div>
              <span className="font-medium text-white">Vilkar Kosambi Blok D</span>
              <Badge variant="outline" className="text-[10px] border-white/20 text-slate-300">PWA v3.0</Badge>
            </div>
            <div className="text-center sm:text-right text-xs text-slate-400">
              <p className="flex items-center gap-1 justify-center sm:justify-end">
                <TrendingUp className="h-3 w-3" />
                Next.js + Prisma + SQLite · Role-based Access
              </p>
              <p className="mt-0.5">© {new Date().getFullYear()} · Siap diupload ke Play Store via TWA</p>
            </div>
          </div>
        </div>
      </footer>

      {/* Reset Data dialog */}
      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset Semua Data?</AlertDialogTitle>
            <AlertDialogDescription>
              <strong className="text-red-600">PERHATIAN:</strong> Semua data akan dihapus permanen:
              <br />• Data warga, kas, tagihan, peminjaman, berkas, dokumentasi, struktur
              <br />• Semua akun admin (kecuali superadmin)
              <br /><br />
              Yang tersisa: <strong>1 akun superadmin</strong> (login: superadmin / super123)
              <br /><br />
              Aksi ini tidak bisa dibatalkan. Pastikan Anda sudah backup data penting.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleResetData}
              disabled={resetting}
              className="bg-red-600 hover:bg-red-700"
            >
              {resetting ? "Meresset..." : "Ya, Reset Semua Data"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Data Contoh dialog (superadmin only) */}
      <AlertDialog open={seedOpen} onOpenChange={setSeedOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Muat Data Contoh?</AlertDialogTitle>
            <AlertDialogDescription>
              Tambahkan data contoh untuk demo/testing:
              <br />• 6 warga contoh
              <br />• Transaksi kas (masuk & keluar)
              <br />• 54 tagihan (3 jenis × 3 bulan × 6 warga)
              <br />• 3 peminjaman contoh
              <br />• 6 dokumentasi (planning & hasil)
              <br />• 10 struktur pengurus + koordinator gang
              <br />• Akun admin, bendahara, sekretaris
              <br /><br />
              Hanya akan berjalan jika database masih kosong (atau data belum ada).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleSeed}
              disabled={seeding}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {seeding ? "Memuat..." : "Ya, Muat Data Contoh"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
