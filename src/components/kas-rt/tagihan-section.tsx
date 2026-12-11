"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import {
  Receipt,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  Users,
  Wallet,
  TrendingUp,
  Settings2,
  ChevronLeft,
  ChevronRight,
  HandCoins,
  Zap,
  Filter,
  Tags,
  Tag,
  AlertCircle,
  Loader2,
  FileDown,
  Percent,
  RefreshCw,
} from "lucide-react";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { authFetch } from "@/lib/api-client";
import { formatRupiah, todayISO, JENIS_TAGIHAN, type Tagihan, type Warga } from "@/lib/kas";

const BULAN_LABEL = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Ags", "Sep", "Okt", "Nov", "Des"];
const BULAN_NAMA = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

interface TagihanStats {
  totalTagihan: number;
  totalNominal: number;
  lunasCount: number;
  belumBayarCount: number;
  totalLunas: number;
  totalBelum: number;
  perJenis: { jenis: string; count: number; nominal: number; lunas: number; belum: number }[];
}

// ---- Urutan & filter Gang (hanya tampilan — data di database tidak diubah) ----

// Urut alami: D1-01 < D2-09 < D10-04 < D11-30 (bukan urutan teks biasa)
function naturalCompare(a: string, b: string): number {
  const pa = a.toLowerCase().match(/\d+|\D+/g) ?? [];
  const pb = b.toLowerCase().match(/\d+|\D+/g) ?? [];
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const x = pa[i];
    const y = pb[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const nx = /^\d+$/.test(x);
    const ny = /^\d+$/.test(y);
    if (nx && ny) {
      const d = parseInt(x, 10) - parseInt(y, 10);
      if (d !== 0) return d;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

// ---- Pembagian gang sesuai buku tagihan RT: kelompok penagihan antar blok ----
// Satu kelompok bisa menyambung 2 blok, mis. D1 rumah 13-27 + D2 rumah 1-11.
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

// Kelompok gang menurut buku; rumah di luar daftar dikelompokkan per blok (mis. "D8")
function gangOf(warga?: { nik?: string | null; noRumah?: string | null } | null): string {
  if (!warga) return "";
  const p = parseBlokRumah(warga.nik, warga.noRumah);
  if (!p) return "";
  const sec = GANG_SECTIONS.find((s) => s.blok === p.blok && p.rumah >= s.min && p.rumah <= s.max);
  return sec ? sec.label : `D${p.blok}`;
}

// Badge penanda potongan iuran / bebas iuran warga (tampil di daftar & matriks tagihan)
function PotonganBadge({ potongan }: { potongan: number }) {
  if (potongan >= 100) {
    return (
      <span className="ml-1 inline-block rounded px-1 py-px text-[9px] font-bold bg-amber-500 text-white align-middle">
        BEBAS
      </span>
    );
  }
  if (potongan > 0) {
    return (
      <span className="ml-1 inline-block rounded px-1 py-px text-[9px] font-bold border border-amber-500 text-amber-600 dark:text-amber-400 align-middle">
        -{potongan}%
      </span>
    );
  }
  return null;
}

// Hitung ulang nominal satu tagihan belum bayar sesuai potongan:
// - harga dasar ("asli") diambil dari penanda [asli:N] di keterangan tagihan;
//   baris TANPA penanda dianggap belum pernah dipotong (nominalnya = harga penuh)
// - potonganBaru 1-99 => nominal dikurangi; 0 => kembali ke nominal penuh;
//   100 => nominal 0 (barisnya sendiri dihapus lewat sinkronNominalWarga)
function hitungNominalPotongan(
  nominal: number,
  keterangan: string | null | undefined,
  potonganBaru: number
): { nominal: number; keterangan: string | null } {
  const m = /\[asli:(\d+)\]/.exec(keterangan || "");
  const asli = m ? Number(m[1]) : nominal;
  const ketBersih = (keterangan || "").replace(/\s*\[asli:\d+\]/g, "").trim();
  if (potonganBaru <= 0) return { nominal: asli, keterangan: ketBersih || null };
  const nominalBaru = potonganBaru >= 100 ? 0 : Math.round(asli * (1 - potonganBaru / 100));
  return { nominal: nominalBaru, keterangan: ketBersih ? `${ketBersih} [asli:${asli}]` : `[asli:${asli}]` };
}

export function TagihanSection({ onRefresh }: { onRefresh?: () => void }) {
  const [list, setList] = useState<Tagihan[]>([]);
  const [stats, setStats] = useState<TagihanStats | null>(null);
  const [wargaList, setWargaList] = useState<Warga[]>([]);
  const [loading, setLoading] = useState(true);

  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [filterJenis, setFilterJenis] = useState<string>("all");
  const [filterBulan, setFilterBulan] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterWarga, setFilterWarga] = useState<string>("all");
  const [filterGang, setFilterGang] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"matrix" | "list">("matrix");

  const [inputOpen, setInputOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [hapusOpen, setHapusOpen] = useState(false);
  const [hapusConfirmOpen, setHapusConfirmOpen] = useState(false);
  const [hapusForm, setHapusForm] = useState({
    jenisTagihan: JENIS_TAGIHAN[0],
    bulan: String(new Date().getMonth() + 1),
    tahun: String(new Date().getFullYear()),
    gang: "all", // "all" = semua gang, atau label gang (mis. "D3/D4") untuk hapus per gang
  });
  const [hapusList, setHapusList] = useState<Tagihan[]>([]);
  const [hapusLoading, setHapusLoading] = useState(false);

  // === Potongan Iuran: atur warga berpotongan / bebas iuran dari menu Tagihan ===
  const [potonganOpen, setPotonganOpen] = useState(false);
  const [potonganSearch, setPotonganSearch] = useState("");
  const [potonganDraft, setPotonganDraft] = useState<Record<string, string>>({});
  const [potonganSavingId, setPotonganSavingId] = useState<string | null>(null);

  // === Lunas Massal: tandai tagihan belum bayar jadi lunas + transaksi kas otomatis ===
  const [lunasOpen, setLunasOpen] = useState(false);
  const [lunasForm, setLunasForm] = useState({
    jenisTagihan: JENIS_TAGIHAN[0],
    bulan: String(new Date().getMonth() + 1),
    tahun: String(new Date().getFullYear()),
    gang: "all", // "all" = semua gang, atau label gang (mis. "D3/D4") untuk lunas per gang
    tanggalBayar: todayISO(),
  });
  const [lunasList, setLunasList] = useState<Tagihan[]>([]);
  const [lunasLoading, setLunasLoading] = useState(false);

  // === Tampilan HP: mode "Per Bulan" (pilih bulan, tandai tiap warga — paling gampang) atau "Setahun" ===
  const [mobileView, setMobileView] = useState<"bulan" | "tahun">("bulan");
  const [mobileMonth, setMobileMonth] = useState<number>(new Date().getMonth() + 1);
  const [syncAllOpen, setSyncAllOpen] = useState(false);
  const [syncAllRunning, setSyncAllRunning] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [actionTarget, setActionTarget] = useState<{ tagihan: Tagihan; action: "bayar" | "batal" } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const handleExportExcel = useCallback(async () => {
    try {
      setExporting(true);
      const params = new URLSearchParams({ tahun: String(year) });
      if (filterJenis && filterJenis !== "all") params.set("jenis", filterJenis);
      const res = await fetch(`/api/tagihan/export-excel?${params.toString()}`);
      if (!res.ok) throw new Error("Gagal export. Coba lagi.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `tagihan-warga-${year}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert(`Export gagal: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setExporting(false);
    }
  }, [year, filterJenis]);

  const [form, setForm] = useState({
    wargaId: "",
    jenisTagihan: JENIS_TAGIHAN[0], // akan di-sync ke jenisList[0] saat openCreate
    nominal: "25000",
    bulan: String(new Date().getMonth() + 1),
    tahun: String(new Date().getFullYear()),
    keterangan: "",
  });

  const [bulkForm, setBulkForm] = useState({
    jenisTagihan: JENIS_TAGIHAN[0],
    nominal: "25000",
    bulan: String(new Date().getMonth() + 1),
    tahun: String(new Date().getFullYear()),
    gang: "all", // "all" = semua warga aktif, atau label gang (mis. "D3/D4") untuk generate per gang
    keterangan: "",
    status: "belum_bayar" as "belum_bayar" | "lunas",
    tanggalBayar: todayISO(),
  });

  // === Dynamic Jenis Tagihan (stored in Setting table) ===
  const [jenisList, setJenisList] = useState<string[]>(JENIS_TAGIHAN);
  const [newJenis, setNewJenis] = useState("");
  const [addingJenis, setAddingJenis] = useState(false);
  const [deletingJenis, setDeletingJenis] = useState<string | null>(null);
  const [jenisToDelete, setJenisToDelete] = useState<string | null>(null);
  const [jenisDialogOpen, setJenisDialogOpen] = useState(false);

  const fetchJenisList = useCallback(async () => {
    try {
      const res = await fetch("/api/setting?key=jenisTagihanList");
      const json = await res.json();
      const raw = json.data;
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setJenisList(parsed.filter((x) => typeof x === "string"));
          }
        } catch {
          // fallback: keep default
        }
      }
    } catch {
      // silent fallback
    }
  }, []);

  useEffect(() => {
    fetchJenisList();
  }, [fetchJenisList]);

  async function handleAddJenis() {
    const trimmed = newJenis.trim();
    if (!trimmed) {
      toast({ title: "Validasi gagal", description: "Nama jenis tidak boleh kosong", variant: "destructive" });
      return;
    }
    if (jenisList.some((j) => j.toLowerCase() === trimmed.toLowerCase())) {
      toast({ title: "Sudah ada", description: `Jenis "${trimmed}" sudah ada di daftar`, variant: "destructive" });
      return;
    }
    setAddingJenis(true);
    try {
      const newList = [...jenisList, trimmed];
      const res = await authFetch("/api/setting", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "jenisTagihanList", value: JSON.stringify(newList) }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Gagal menyimpan");
      }
      setJenisList(newList);
      setNewJenis("");
      toast({ title: "Jenis ditambahkan", description: `"${trimmed}" berhasil ditambahkan` });
    } catch (err) {
      toast({
        title: "Gagal menambahkan",
        description: err instanceof Error ? err.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setAddingJenis(false);
    }
  }

  async function handleDeleteJenis() {
    if (!jenisToDelete) return;
    const target = jenisToDelete;
    // Cek apakah jenis sedang dipakai di tagihan mana pun
    const usedCount = list.filter((t) => t.jenisTagihan === target).length;
    if (usedCount > 0) {
      toast({
        title: "Tidak bisa hapus",
        description: `Jenis "${target}" sedang dipakai oleh ${usedCount} tagihan. Hapus atau ubah tagihan tersebut dulu.`,
        variant: "destructive",
      });
      setJenisToDelete(null);
      return;
    }
    setDeletingJenis(target);
    try {
      const newList = jenisList.filter((j) => j !== target);
      const res = await authFetch("/api/setting", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "jenisTagihanList", value: JSON.stringify(newList) }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Gagal menyimpan");
      }
      setJenisList(newList);
      // Kalau jenis aktif di filter/form dihapus, reset
      if (filterJenis === target) setFilterJenis("all");
      if (form.jenisTagihan === target) setForm({ ...form, jenisTagihan: newList[0] || "" });
      if (bulkForm.jenisTagihan === target) setBulkForm({ ...bulkForm, jenisTagihan: newList[0] || "" });
      toast({ title: "Jenis dihapus", description: `"${target}" dihapus dari daftar` });
      setJenisToDelete(null);
    } catch (err) {
      toast({
        title: "Gagal menghapus",
        description: err instanceof Error ? err.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setDeletingJenis(null);
    }
  }

  const { toast } = useToast();

  const fetchList = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set("year", String(year));
    if (filterJenis !== "all") params.set("jenis", filterJenis);
    if (filterBulan !== "all") params.set("month", filterBulan);
    if (filterStatus !== "all") params.set("status", filterStatus);
    if (filterWarga !== "all") params.set("wargaId", filterWarga);
    fetch(`/api/tagihan?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => {
        setList(j.data || []);
        setStats(j.stats || null);
      })
      .finally(() => setLoading(false));
  }, [year, filterJenis, filterBulan, filterStatus, filterWarga]);

  useEffect(() => {
    fetch("/api/warga")
      .then((r) => r.json())
      .then((j) => setWargaList(j.data || []));
  }, []);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  function openCreate() {
    setForm({
      wargaId: "",
      jenisTagihan: jenisList[0] || JENIS_TAGIHAN[0],
      nominal: "25000",
      bulan: String(new Date().getMonth() + 1),
      tahun: String(year),
      keterangan: "",
    });
    setEditingId(null);
    setInputOpen(true);
  }

  function openEdit(t: Tagihan) {
    setForm({
      wargaId: t.wargaId,
      jenisTagihan: t.jenisTagihan,
      nominal: String(t.nominal),
      bulan: String(t.bulan),
      tahun: String(t.tahun),
      keterangan: t.keterangan || "",
    });
    setEditingId(t.id);
    setInputOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.wargaId || !form.jenisTagihan || !form.nominal || !form.bulan || !form.tahun) {
      toast({ title: "Validasi gagal", description: "Semua field wajib diisi", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch(editingId ? `/api/tagihan/${editingId}` : "/api/tagihan", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          nominal: Number(form.nominal),
          bulan: Number(form.bulan),
          tahun: Number(form.tahun),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menyimpan");
      toast({
        title: "Berhasil",
        description: editingId ? "Tagihan diperbarui" : "Tagihan ditambahkan",
      });
      setInputOpen(false);
      fetchList();
      onRefresh?.();
    } catch (err) {
      toast({
        title: "Gagal",
        description: err instanceof Error ? err.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleBulkGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!bulkForm.jenisTagihan || !bulkForm.nominal || !bulkForm.bulan || !bulkForm.tahun) {
      toast({ title: "Validasi gagal", description: "Semua field wajib diisi", variant: "destructive" });
      return;
    }
    if (bulkForm.gang !== "all" && bulkTargets.length === 0) {
      toast({ title: "Tidak ada warga", description: `Tidak ada warga aktif di Gang ${bulkForm.gang}`, variant: "destructive" });
      return;
    }
    if (bulkTargets.length > 0 && bulkCreateCount === 0) {
      toast({ title: "Tidak ada tagihan dibuat", description: "Semua warga target bebas iuran (potongan 100%)", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch("/api/tagihan?bulk=true", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jenisTagihan: bulkForm.jenisTagihan,
          nominal: Number(bulkForm.nominal),
          bulan: Number(bulkForm.bulan),
          tahun: Number(bulkForm.tahun),
          gang: bulkForm.gang === "all" ? undefined : bulkForm.gang,
          keterangan: bulkForm.keterangan,
          status: bulkForm.status,
          tanggalBayar: bulkForm.status === "lunas" ? bulkForm.tanggalBayar : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal generate");
      toast({
        title: "Berhasil",
        description: json.message,
      });
      setBulkOpen(false);
      fetchList();
      onRefresh?.();
    } catch (err) {
      toast({
        title: "Gagal",
        description: err instanceof Error ? err.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleAction() {
    if (!actionTarget) return;
    setActionLoading(true);
    try {
      const res = await authFetch(`/api/tagihan/${actionTarget.tagihan.id}?action=${actionTarget.action}`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memproses");
      toast({
        title: "Berhasil",
        description:
          actionTarget.action === "bayar"
            ? `Tagihan ${actionTarget.tagihan.warga?.namaLengkap} dilunasi (${formatRupiah(actionTarget.tagihan.nominal)})`
            : `Pembayaran tagihan ${actionTarget.tagihan.warga?.namaLengkap} dibatalkan`,
      });
      setActionTarget(null);
      fetchList();
      onRefresh?.();
    } catch (err) {
      toast({
        title: "Gagal",
        description: err instanceof Error ? err.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  }

  async function handleDelete() {
    if (!deleteId) return;
    try {
      const res = await authFetch(`/api/tagihan/${deleteId}`, { method: "DELETE" });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Gagal menghapus");
      }
      toast({ title: "Berhasil", description: "Tagihan dihapus" });
      setDeleteId(null);
      fetchList();
      onRefresh?.();
    } catch (err) {
      toast({
        title: "Gagal",
        description: err instanceof Error ? err.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    }
  }

  // Build matrix data: warga x bulan untuk jenis terpilih (matrix view)
  const matrixJenis = filterJenis !== "all" ? filterJenis : (jenisList[0] || JENIS_TAGIHAN[0]);

  // Daftar gang yang ada di data + jumlah warga aktifnya (dinamis, ikut data asli)
  const gangs = useMemo(() => {
    const count = new Map<string, number>();
    wargaList.forEach((w) => {
      if (w.status !== "aktif") return;
      const g = gangOf(w);
      if (g) count.set(g, (count.get(g) || 0) + 1);
    });
    return Array.from(count.entries()).sort((a, b) => naturalCompare(a[0], b[0]));
  }, [wargaList]);

  // Target Generate Massal: warga aktif pada gang terpilih (atau semua jika "all")
  const bulkTargets = useMemo(() => {
    const aktif = wargaList.filter((w) => w.status === "aktif");
    if (bulkForm.gang === "all") return aktif;
    return aktif.filter((w) => gangOf(w) === bulkForm.gang);
  }, [wargaList, bulkForm.gang]);

  // Potongan iuran: penanda [potongan:X] di Keterangan warga (sinkron dengan api/tagihan/route.ts)
  const potonganOf = useCallback((w: { keterangan?: string | null }): number => {
    const m = /\[potongan:(\d{1,3})\]/.exec(w.keterangan || "");
    if (!m) return 0;
    return Math.max(0, Math.min(100, Number(m[1])));
  }, []);

  // Potongan per warga berdasarkan ID (untuk penanda di daftar tagihan)
  const potonganById = useMemo(() => {
    const m = new Map<string, number>();
    wargaList.forEach((w) => m.set(w.id, potonganOf(w)));
    return m;
  }, [wargaList, potonganOf]);

  const bulkBebasCount = bulkTargets.filter((w) => potonganOf(w) >= 100).length;
  const bulkPotonganCount = bulkTargets.filter((w) => {
    const p = potonganOf(w);
    return p > 0 && p < 100;
  }).length;
  const bulkCreateCount = bulkTargets.length - bulkBebasCount;

  // Sesuaikan nominal semua tagihan BELUM BAYAR warga ini (tahun aktif) mengikuti potongan,
  // supaya total tagihan langsung ikut sesuai. Bebas iuran (100%) => tagihan belum bayar dihapus
  // (setara perilaku Generate Massal yang melewati warga bebas iuran). Tagihan lunas tidak disentuh.
  async function sinkronNominalWarga(wargaId: string, potonganBaru: number): Promise<number> {
    const res = await fetch(`/api/tagihan?year=${year}&wargaId=${wargaId}&status=belum_bayar`);
    const j = await res.json();
    const targets: Tagihan[] = j.data || [];
    let n = 0;
    await Promise.all(
      targets.map(async (t) => {
        try {
          if (potonganBaru >= 100) {
            const r2 = await authFetch(`/api/tagihan/${t.id}`, { method: "DELETE" });
            if (r2.ok) n++;
            return;
          }
          const hit = hitungNominalPotongan(t.nominal, t.keterangan, potonganBaru);
          if (hit.nominal === t.nominal && (hit.keterangan || "") === (t.keterangan || "")) return;
          const r2 = await authFetch(`/api/tagihan/${t.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              wargaId: t.wargaId,
              jenisTagihan: t.jenisTagihan,
              nominal: hit.nominal,
              bulan: t.bulan,
              tahun: t.tahun,
              keterangan: hit.keterangan || "",
            }),
          });
          if (r2.ok) n++;
        } catch {
          // baris yang gagal dibiarkan; jumlah yang berhasil dilaporkan di toast
        }
      })
    );
    return n;
  }

  // Terapkan potongan yang sudah tersimpan ke SEMUA tagihan belum bayar (semua warga berpotongan,
  // tahun aktif). Dipakai sekali setelah memasang fitur ini agar total tagihan langsung sesuai potongan.
  async function terapkanSemuaPotongan(): Promise<number> {
    const targets = wargaList.filter((w) => potonganOf(w) > 0);
    let total = 0;
    for (const w of targets) {
      total += await sinkronNominalWarga(w.id, potonganOf(w));
    }
    return total;
  }

  // Simpan potongan satu warga (PATCH /api/tagihan?potongan=true — tersimpan di Keterangan warga)
  async function simpanPotongan(w: Warga) {
    const raw = potonganDraft[w.id] ?? String(potonganOf(w));
    const pot = Math.max(0, Math.min(100, Math.round(Number(raw) || 0)));
    setPotonganSavingId(w.id);
    try {
      const res = await authFetch("/api/tagihan?potongan=true", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wargaId: w.id, potonganPersen: pot }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menyimpan potongan");
      // Hitung ulang nominal tagihan belum bayar warga ini supaya semua total ikut sesuai potongan
      const nSync = await sinkronNominalWarga(w.id, pot);
      setWargaList((prev) =>
        prev.map((x) => (x.id === w.id ? { ...x, keterangan: json.keterangan } : x))
      );
      setPotonganDraft((prev) => ({ ...prev, [w.id]: String(pot) }));
      fetchList();
      onRefresh?.();
      toast({
        title: "Tersimpan",
        description: `${json.message}${nSync > 0 ? ` — ${nSync} tagihan belum bayar disesuaikan` : ""}`,
      });
    } catch (err) {
      toast({
        title: "Gagal",
        description: err instanceof Error ? err.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setPotonganSavingId(null);
    }
  }

  // === Hapus Massal: tagihan BELUM BAYAR yang sudah digenerate ===
  // Ambil data asli dari database sesuai jenis+bulan+tahun yang dipilih
  const fetchHapusPreview = useCallback(async () => {
    setHapusLoading(true);
    try {
      const res = await authFetch(
        `/api/tagihan?year=${hapusForm.tahun}&month=${hapusForm.bulan}&jenis=${encodeURIComponent(hapusForm.jenisTagihan)}&status=belum_bayar`
      );
      const json = await res.json();
      setHapusList(res.ok ? json.data || [] : []);
    } catch {
      setHapusList([]);
    } finally {
      setHapusLoading(false);
    }
  }, [hapusForm.tahun, hapusForm.bulan, hapusForm.jenisTagihan]);

  useEffect(() => {
    if (hapusOpen) fetchHapusPreview();
  }, [hapusOpen, fetchHapusPreview]);

  // Yang akan dihapus: tagihan belum bayar pada gang terpilih (atau semua jika "all")
  const hapusTargets = useMemo(() => {
    if (hapusForm.gang === "all") return hapusList;
    return hapusList.filter((t) => gangOf(t.warga) === hapusForm.gang);
  }, [hapusList, hapusForm.gang]);

  const hapusTotalNominal = useMemo(
    () => hapusTargets.reduce((a, b) => a + b.nominal, 0),
    [hapusTargets]
  );

  async function handleBulkDelete() {
    if (!hapusForm.jenisTagihan || !hapusForm.bulan || !hapusForm.tahun) {
      toast({ title: "Validasi gagal", description: "Jenis, bulan, dan tahun wajib diisi", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch("/api/tagihan?bulk=true", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jenisTagihan: hapusForm.jenisTagihan,
          bulan: Number(hapusForm.bulan),
          tahun: Number(hapusForm.tahun),
          gang: hapusForm.gang === "all" ? undefined : hapusForm.gang,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menghapus");
      toast({
        title: "Berhasil",
        description: json.message,
      });
      setHapusConfirmOpen(false);
      setHapusOpen(false);
      fetchList();
      onRefresh?.();
    } catch (err) {
      toast({
        title: "Gagal",
        description: err instanceof Error ? err.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  // === Lunas Massal: pratinjau + eksekusi (POST /api/tagihan?bulk_lunas=true) ===
  const fetchLunasPreview = useCallback(async () => {
    setLunasLoading(true);
    try {
      const res = await authFetch(
        `/api/tagihan?year=${lunasForm.tahun}&month=${lunasForm.bulan}&jenis=${encodeURIComponent(lunasForm.jenisTagihan)}&status=belum_bayar`
      );
      const json = await res.json();
      setLunasList(res.ok ? json.data || [] : []);
    } catch {
      setLunasList([]);
    } finally {
      setLunasLoading(false);
    }
  }, [lunasForm.tahun, lunasForm.bulan, lunasForm.jenisTagihan]);

  useEffect(() => {
    if (lunasOpen) fetchLunasPreview();
  }, [lunasOpen, fetchLunasPreview]);

  // Yang akan dilunasi: tagihan belum bayar pada gang terpilih (atau semua jika "all")
  const lunasTargets = useMemo(() => {
    if (lunasForm.gang === "all") return lunasList;
    return lunasList.filter((t) => gangOf(t.warga) === lunasForm.gang);
  }, [lunasList, lunasForm.gang]);

  const lunasTotalNominal = useMemo(
    () => lunasTargets.reduce((a, b) => a + b.nominal, 0),
    [lunasTargets]
  );

  async function handleLunasMassal() {
    if (!lunasForm.jenisTagihan || !lunasForm.bulan || !lunasForm.tahun) {
      toast({ title: "Validasi gagal", description: "Jenis, bulan, dan tahun wajib diisi", variant: "destructive" });
      return;
    }
    if (lunasTargets.length === 0) {
      toast({ title: "Tidak ada tagihan", description: "Tidak ada tagihan belum bayar yang cocok", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch("/api/tagihan?bulk_lunas=true", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jenisTagihan: lunasForm.jenisTagihan,
          bulan: Number(lunasForm.bulan),
          tahun: Number(lunasForm.tahun),
          gang: lunasForm.gang === "all" ? undefined : lunasForm.gang,
          tanggalBayar: lunasForm.tanggalBayar || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menandai lunas");
      toast({ title: "Berhasil", description: json.message });
      setLunasOpen(false);
      fetchList();
      onRefresh?.();
    } catch (err) {
      toast({
        title: "Gagal",
        description: err instanceof Error ? err.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  // Baris matriks: saring per gang + urut D1 -> D11
  const matrixWarga = useMemo(() => {
    return wargaList
      .filter((w) => w.status === "aktif")
      .filter((w) => filterGang === "all" || gangOf(w) === filterGang)
      .sort(
        (a, b) =>
          naturalCompare(a.nik, b.nik) ||
          (a.namaLengkap || "").localeCompare(b.namaLengkap || "", "id")
      );
  }, [wargaList, filterGang]);

  // Tagihan di mode Daftar: saring per gang + urut menurut warga (D1 -> D11)
  const visibleList = useMemo(() => {
    const filtered =
      filterGang === "all" ? list : list.filter((t) => gangOf(t.warga) === filterGang);
    return [...filtered].sort(
      (a, b) =>
        naturalCompare(a.warga?.nik || "", b.warga?.nik || "") ||
        (a.warga?.namaLengkap || "").localeCompare(b.warga?.namaLengkap || "", "id") ||
        a.bulan - b.bulan
    );
  }, [list, filterGang]);
  const matrixData = matrixWarga.map((w) => {
    const months: { month: number; tagihan?: Tagihan }[] = [];
    for (let i = 1; i <= 12; i++) {
      const t = list.find(
        (x) => x.wargaId === w.id && x.bulan === i && x.tahun === year && x.jenisTagihan === matrixJenis
      );
      months.push({ month: i, tagihan: t });
    }
    const paid = months.filter((m) => m.tagihan?.status === "lunas").length;
    const totalNominal = months.reduce((a, b) => a + (b.tagihan?.nominal || 0), 0);
    const totalLunas = months
      .filter((m) => m.tagihan?.status === "lunas")
      .reduce((a, b) => a + (b.tagihan?.nominal || 0), 0);
    return { warga: w, months, paid, totalNominal, totalLunas };
  });

  // TOTAL per bulan: menjumlahkan tagihan yang tampil di matriks (ikut filter gang & jenis)
  const matrixTotals = Array.from({ length: 12 }, (_, i) => {
    let nominal = 0;
    let lunas = 0;
    let belum = 0;
    let count = 0;
    matrixData.forEach((row) => {
      const t = row.months[i]?.tagihan;
      if (!t) return;
      nominal += t.nominal;
      count += 1;
      if (t.status === "lunas") lunas += t.nominal;
      else belum += t.nominal;
    });
    return { month: i + 1, nominal, lunas, belum, count };
  });
  const matrixTotalSemua = matrixTotals.reduce((a, b) => a + b.nominal, 0);
  const matrixTotalLunas = matrixTotals.reduce((a, b) => a + b.lunas, 0);

  const collectionRate = stats && stats.totalNominal > 0
    ? Math.round((stats.totalLunas / stats.totalNominal) * 100)
    : 0;

  return (
    <div className="space-y-4">
      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 md:gap-4 md:grid-cols-4">
        <Card className="card-lift relative overflow-hidden border-0 shadow-lg shadow-violet-500/20">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-violet-500 to-purple-600" />
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Tagihan</CardTitle>
            <div className="rounded-full bg-violet-50 dark:bg-violet-950 p-2">
              <Receipt className="h-4 w-4 text-violet-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-violet-600">{stats?.totalTagihan || 0}</div>
            <p className="text-xs text-muted-foreground mt-1">{formatRupiah(stats?.totalNominal || 0)}</p>
          </CardContent>
        </Card>

        <Card className="card-lift relative overflow-hidden border-0 shadow-lg shadow-emerald-500/20">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-600" />
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Sudah Lunas</CardTitle>
            <div className="rounded-full bg-emerald-50 dark:bg-emerald-950 p-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-emerald-600">{stats?.lunasCount || 0}</div>
            <p className="text-xs text-muted-foreground mt-1">{formatRupiah(stats?.totalLunas || 0)}</p>
          </CardContent>
        </Card>

        <Card className="card-lift relative overflow-hidden border-0 shadow-lg shadow-rose-500/20">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-500 to-red-600" />
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Belum Bayar</CardTitle>
            <div className="rounded-full bg-rose-50 dark:bg-rose-950 p-2">
              <XCircle className="h-4 w-4 text-rose-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-rose-600">{stats?.belumBayarCount || 0}</div>
            <p className="text-xs text-muted-foreground mt-1">{formatRupiah(stats?.totalBelum || 0)}</p>
          </CardContent>
        </Card>

        <Card className="card-lift relative overflow-hidden border-0 shadow-lg shadow-cyan-500/20">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-cyan-500 to-blue-600" />
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Tingkat Penagihan</CardTitle>
            <div className="rounded-full bg-cyan-50 dark:bg-cyan-950 p-2">
              <TrendingUp className="h-4 w-4 text-cyan-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-cyan-600">{collectionRate}%</div>
            <Progress value={collectionRate} className="h-1.5 mt-2" />
          </CardContent>
        </Card>
      </div>

      {/* Main card */}
      <Card className="card-lift shadow-md border-0">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <div className="rounded-lg bg-violet-50 dark:bg-violet-950 p-2">
                  <HandCoins className="h-4 w-4 text-violet-600" />
                </div>
                Data Tagihan Warga
              </CardTitle>
              <CardDescription className="text-sm mt-1">
                Input & kelola tagihan iuran warga per bulan. Tandai lunas → otomatis masuk Kas Vilkar Kosambi Blok D.
              </CardDescription>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button variant="outline" size="sm" onClick={handleExportExcel} disabled={exporting} className="gap-1.5">
                {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                <span className="hidden sm:inline">Export Tagihan</span>
                <span className="sm:hidden">Export</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => setJenisDialogOpen(true)} className="gap-1.5">
                <Tags className="h-4 w-4" />
                <span className="hidden sm:inline">Kelola Jenis</span>
                <span className="sm:hidden">Jenis</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => setBulkOpen(true)} className="gap-1.5">
                <Zap className="h-4 w-4" />
                <span className="hidden sm:inline">Generate Massal</span>
                <span className="sm:hidden">Generate</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setHapusOpen(true)}
                className="gap-1.5 border-rose-200 text-rose-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
              >
                <Trash2 className="h-4 w-4" />
                <span className="hidden sm:inline">Hapus Massal</span>
                <span className="sm:hidden">Hapus</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setPotonganDraft({});
                  setPotonganOpen(true);
                }}
                className="gap-1.5 border-amber-200 text-amber-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700 dark:border-amber-900 dark:text-amber-400 dark:hover:bg-amber-950/40 dark:hover:text-amber-300"
              >
                <Percent className="h-4 w-4" />
                <span className="hidden sm:inline">Potongan Iuran</span>
                <span className="sm:hidden">Potongan</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setLunasOpen(true)}
                className="gap-1.5 border-emerald-200 text-emerald-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-emerald-900 dark:text-emerald-400 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span className="hidden sm:inline">Lunas Massal</span>
                <span className="sm:hidden">Lunas</span>
              </Button>
              <Button onClick={openCreate} className="gap-1.5 shadow-md bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700">
                <Plus className="h-4 w-4" /> Input Tagihan
              </Button>
            </div>
          </div>

          {/* Filters */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2 mt-4">
            <div className="space-y-1">
              <Label className="text-xs">Tahun</Label>
              <div className="flex gap-1">
                <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => setYear((y) => y - 1)}>
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <Input value={year} onChange={(e) => setYear(Number(e.target.value) || new Date().getFullYear())} className="text-center h-9" />
                <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => setYear((y) => y + 1)}>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Jenis</Label>
              <Select value={filterJenis} onValueChange={setFilterJenis}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua</SelectItem>
                  {jenisList.map((j) => (
                    <SelectItem key={j} value={j}>{j}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Bulan</Label>
              <Select value={filterBulan} onValueChange={setFilterBulan}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua</SelectItem>
                  {BULAN_NAMA.map((b, i) => (
                    <SelectItem key={i} value={String(i + 1)}>{b}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Status</Label>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua</SelectItem>
                  <SelectItem value="belum_bayar">Belum Bayar</SelectItem>
                  <SelectItem value="lunas">Lunas</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Gang</Label>
              <Select value={filterGang} onValueChange={setFilterGang}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua</SelectItem>
                  {gangs.map(([g, n]) => (
                    <SelectItem key={g} value={g}>Gang {g} ({n})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 col-span-2 sm:col-span-1">
              <Label className="text-xs">Warga</Label>
              <Select value={filterWarga} onValueChange={setFilterWarga}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua</SelectItem>
                  {wargaList.map((w) => (
                    <SelectItem key={w.id} value={w.id}>{w.namaLengkap}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 flex items-end">
              <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as "matrix" | "list")}>
                <TabsList className="h-9">
                  <TabsTrigger value="matrix" className="text-xs px-3">Matriks</TabsTrigger>
                  <TabsTrigger value="list" className="text-xs px-3">Daftar</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-12 rounded shimmer" />
              ))}
            </div>
          ) : viewMode === "matrix" ? (
            /* MATRIX VIEW */
            matrixWarga.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Users className="h-10 w-10 mx-auto mb-2 opacity-40" />
                {filterGang !== "all"
                  ? `Tidak ada warga aktif di Gang ${filterGang}.`
                  : "Belum ada warga aktif. Tambahkan data warga terlebih dahulu."}
              </div>
            ) : (
              <>
                <div className="mb-3 flex items-center gap-2 text-sm">
                  <Filter className="h-4 w-4 text-muted-foreground" />
                  <span className="text-muted-foreground">Matriks untuk jenis:</span>
                  <Badge className="bg-violet-500 hover:bg-violet-600">{matrixJenis}</Badge>
                  <span className="text-muted-foreground">tahun {year}</span>
                  {filterGang !== "all" && (
                    <Badge className="bg-blue-500 hover:bg-blue-600">Gang {filterGang}</Badge>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-4 mb-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex h-4 w-4 rounded bg-emerald-500 items-center justify-center">
                      <CheckCircle2 className="h-3 w-3 text-white" />
                    </span>
                    <span className="text-muted-foreground">Lunas</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex h-4 w-4 rounded bg-rose-100 dark:bg-rose-950 items-center justify-center">
                      <XCircle className="h-3 w-3 text-rose-500" />
                    </span>
                    <span className="text-muted-foreground">Belum Bayar</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex h-4 w-4 rounded bg-muted" />
                    <span className="text-muted-foreground">Belum ada tagihan</span>
                  </div>
                </div>
                {/* TOTAL per bulan (HP) — mengikuti filter yang dipilih */}
                <div className="md:hidden mb-3">
                  <div className="text-xs font-medium text-muted-foreground mb-1.5">
                    Total per bulan {year}
                    {filterGang !== "all" ? ` — Gang ${filterGang}` : ""}
                    {filterJenis !== "all" ? ` — ${matrixJenis}` : ""}
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
                    {matrixTotals.map((t) => (
                      <div
                        key={t.month}
                        className={`flex-shrink-0 rounded-lg border px-2.5 py-1.5 text-center min-w-[78px] ${
                          t.nominal > 0 ? "bg-background" : "bg-muted/40 text-muted-foreground"
                        }`}
                        title={`${BULAN_NAMA[t.month - 1]} ${year}: ${t.count} tagihan — total ${formatRupiah(t.nominal)}, lunas ${formatRupiah(t.lunas)}, belum ${formatRupiah(t.belum)}`}
                      >
                        <div className="text-[11px] font-semibold">{BULAN_LABEL[t.month - 1]}</div>
                        <div className="text-[10px] font-bold text-violet-600">
                          {t.nominal > 0 ? formatRupiah(t.nominal) : "—"}
                        </div>
                        {t.nominal > 0 && (
                          <div className="text-[9px] text-emerald-600 leading-tight">
                            Lunas {formatRupiah(t.lunas)}
                          </div>
                        )}
                      </div>
                    ))}
                    <div className="flex-shrink-0 rounded-lg bg-violet-50 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 px-2.5 py-1.5 text-center min-w-[88px]">
                      <div className="text-[11px] font-semibold text-violet-700 dark:text-violet-300">Semua</div>
                      <div className="text-[10px] font-bold text-violet-600">{formatRupiah(matrixTotalSemua)}</div>
                      <div className="text-[9px] text-emerald-600 leading-tight">Lunas {formatRupiah(matrixTotalLunas)}</div>
                    </div>
                  </div>
                </div>
                {/* MOBILE: pilih mode tampilan */}
                <div className="md:hidden flex items-center justify-between gap-2 mb-2">
                  <div className="text-xs font-medium text-muted-foreground">Pilih bulan, lalu ketuk warga</div>
                  <Tabs value={mobileView} onValueChange={(v) => setMobileView(v as "bulan" | "tahun")}>
                    <TabsList className="h-8">
                      <TabsTrigger value="bulan" className="text-[11px] px-2.5">Per Bulan</TabsTrigger>
                      <TabsTrigger value="tahun" className="text-[11px] px-2.5">Setahun</TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>
                {/* MOBILE mode PER BULAN: satu bulan saja, satu baris = satu warga, tombol besar */}
                {mobileView === "bulan" && (
                <div className="md:hidden space-y-2">
                  {/* Pemilih bulan: chips geser, angka jumlah tagihan ikut tampil */}
                  <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
                    {BULAN_NAMA.map((b, i) => {
                      const mt = matrixTotals[i];
                      const active = mobileMonth === i + 1;
                      return (
                        <button
                          key={b}
                          onClick={() => setMobileMonth(i + 1)}
                          className={`flex-shrink-0 rounded-lg border px-3 py-2 text-center transition-all active:scale-95 ${
                            active
                              ? "bg-violet-600 text-white border-violet-600 shadow-md"
                              : mt && mt.nominal > 0
                              ? "bg-background text-foreground"
                              : "bg-muted/40 text-muted-foreground"
                          }`}
                        >
                          <div className="text-[11px] font-semibold">{b.slice(0, 3)}</div>
                          {mt && mt.nominal > 0 && (
                            <div className={`text-[9px] leading-tight ${active ? "text-white/80" : "text-muted-foreground"}`}>
                              {mt.count} tagihan
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {/* Ringkasan bulan terpilih */}
                  {(() => {
                    const mt = matrixTotals[mobileMonth - 1];
                    if (!mt || mt.nominal === 0) {
                      return (
                        <div className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
                          Belum ada tagihan {BULAN_NAMA[mobileMonth - 1]} {year}
                          {filterGang !== "all" ? ` untuk Gang ${filterGang}` : ""} — buat dulu lewat tombol "Generate".
                        </div>
                      );
                    }
                    return (
                      <div className="rounded-lg border bg-card p-3 text-xs flex flex-wrap items-center justify-between gap-1">
                        <span className="font-semibold">{BULAN_NAMA[mobileMonth - 1]} {year}</span>
                        <span className="text-muted-foreground">
                          Lunas <span className="font-bold text-emerald-600">{formatRupiah(mt.lunas)}</span>
                          {" "}dari {formatRupiah(mt.nominal)} ({mt.count} warga)
                        </span>
                      </div>
                    );
                  })()}
                  {/* Daftar warga bulan terpilih: ketuk tombol besar di kanan untuk lunasi / batalkan */}
                  {matrixData.map((row) => {
                    const t = row.months[mobileMonth - 1]?.tagihan;
                    const isCur = new Date().getMonth() + 1 === mobileMonth && new Date().getFullYear() === year;
                    return (
                      <div key={row.warga.id} className="rounded-xl border bg-card px-3 py-2.5 shadow-sm flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-sm truncate">
                            {row.warga.namaLengkap}
                            {row.warga.kepalaKeluarga && (
                              <Badge variant="secondary" className="ml-1 text-[9px] py-0 align-middle">KK</Badge>
                            )}
                            <PotonganBadge potongan={potonganOf(row.warga)} />
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {row.warga.noRumah ? `Rumah ${row.warga.noRumah}` : row.warga.nik} · lunas {row.paid}/12 bulan
                          </div>
                        </div>
                        {t ? (
                          <button
                            onClick={() => setActionTarget({ tagihan: t, action: t.status === "lunas" ? "batal" : "bayar" })}
                            title={`${row.warga.namaLengkap} - ${BULAN_NAMA[mobileMonth - 1]} ${year} - ${
                              t.status === "lunas" ? `Lunas (${formatRupiah(t.nominal)}). Ketuk untuk batalkan.` : `Belum bayar (${formatRupiah(t.nominal)}). Ketuk untuk lunasi.`
                            }`}
                            className={`flex-shrink-0 rounded-lg px-3 py-2.5 text-xs font-bold transition-all active:scale-95 min-w-[104px] text-center ${
                              t.status === "lunas"
                                ? "bg-emerald-500 hover:bg-emerald-600 text-white shadow-sm"
                                : isCur
                                ? "bg-rose-500 hover:bg-rose-600 text-white shadow-sm"
                                : "bg-rose-100 dark:bg-rose-950 hover:bg-rose-200 dark:hover:bg-rose-900 text-rose-600 dark:text-rose-400 ring-1 ring-rose-300"
                            }`}
                          >
                            {t.status === "lunas" ? (
                              <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" />LUNAS</span>
                            ) : (
                              "TANDAI LUNAS"
                            )}
                            <div className={`text-[9px] font-medium leading-tight ${t.status === "lunas" ? "text-white/80" : "opacity-70"}`}>
                              {formatRupiah(t.nominal)}
                            </div>
                          </button>
                        ) : (
                          <span className="flex-shrink-0 rounded-lg bg-muted/50 text-muted-foreground px-3 py-2.5 text-xs min-w-[104px] text-center">
                            Tidak ada
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
                )}
                {/* MOBILE mode SETAHUN: card per warga, 12 bulan grid 4x3 */}
                {mobileView === "tahun" && <div className="md:hidden space-y-2">
                  {matrixData.map((row) => {
                    return (
                      <div
                        key={row.warga.id}
                        className="rounded-xl border bg-card p-3 shadow-sm"
                      >
                        {/* Header: nama + total */}
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-sm truncate" title={row.warga.namaLengkap}>
                              {row.warga.namaLengkap}
                              {row.warga.kepalaKeluarga && (
                                <Badge variant="secondary" className="ml-1 text-[9px] py-0 align-middle">KK</Badge>
                              )}
                              <PotonganBadge potongan={potonganOf(row.warga)} />
                            </div>
                            <div className="text-[11px] text-muted-foreground truncate">
                              {row.warga.noRumah ? `Rumah ${row.warga.noRumah}` : row.warga.nik}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-bold text-emerald-600 text-sm leading-none">{row.paid}/12</div>
                            <div className="text-[10px] text-muted-foreground mt-0.5">{formatRupiah(row.totalLunas)}</div>
                          </div>
                        </div>
                        {/* 12 bulan grid 4x3 (3 row x 4 col) */}
                        <div className="grid grid-cols-4 gap-1.5">
                          {row.months.map((mo) => {
                            const t = mo.tagihan;
                            const isCurrentMonth = new Date().getMonth() + 1 === mo.month && new Date().getFullYear() === year;
                            const label = BULAN_LABEL[mo.month - 1];
                            return (
                              <button
                                key={mo.month}
                                onClick={() => t && setActionTarget({ tagihan: t, action: t.status === "lunas" ? "batal" : "bayar" })}
                                disabled={!t}
                                title={
                                  t
                                    ? `${row.warga.namaLengkap} - ${BULAN_NAMA[mo.month - 1]} ${year} - ${
                                        t.status === "lunas" ? `Lunas (${formatRupiah(t.nominal)}). Klik untuk batalkan.` : `Belum bayar (${formatRupiah(t.nominal)}). Klik untuk lunasi.`
                                      }`
                                    : `${row.warga.namaLengkap} - ${BULAN_NAMA[mo.month - 1]} ${year} - Belum ada tagihan`
                                }
                                className={`flex flex-col items-center justify-center aspect-square rounded-lg transition-all text-[10px] font-medium ${
                                  t
                                    ? t.status === "lunas"
                                      ? "bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white shadow-sm"
                                      : isCurrentMonth
                                      ? "bg-rose-100 dark:bg-rose-950 hover:bg-rose-200 dark:hover:bg-rose-900 text-rose-600 dark:text-rose-400 ring-1 ring-rose-300"
                                      : "bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900 text-rose-500"
                                    : "bg-muted/50 text-muted-foreground cursor-default"
                                }`}
                              >
                                <span className="opacity-80">{label}</span>
                                {t ? (
                                  t.status === "lunas" ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 mt-0.5" />
                                  ) : (
                                    <XCircle className="h-3.5 w-3.5 mt-0.5" />
                                  )
                                ) : (
                                  <span className="text-[10px] mt-0.5">—</span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>}

                {/* DESKTOP: keep horizontal scroll table */}
                <div className="hidden md:block overflow-x-auto rounded-lg border scrollbar-thin">
                  <table className="w-full text-sm border-collapse min-w-[760px]">
                    <thead>
                      <tr className="bg-muted/50">
                        <th className="sticky left-0 z-20 bg-muted/50 px-3 py-2 text-left font-medium text-muted-foreground min-w-[160px]">
                          Warga
                        </th>
                        {BULAN_LABEL.map((m, i) => (
                          <th key={i} className="px-2 py-2 text-center font-medium text-muted-foreground min-w-[48px]">
                            {m}
                          </th>
                        ))}
                        <th className="px-3 py-2 text-center font-medium text-muted-foreground bg-muted/70 sticky right-0 z-20">
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {matrixData.map((row, idx) => {
                        const currentMonth = new Date().getMonth() + 1;
                        const isCurrentYear = year === new Date().getFullYear();
                        return (
                          <tr key={row.warga.id} className={idx % 2 === 0 ? "bg-background" : "bg-muted/20"}>
                            <td className="sticky left-0 z-10 px-3 py-2 bg-inherit border-r">
                              <div className="font-medium truncate max-w-[150px]" title={row.warga.namaLengkap}>
                                {row.warga.namaLengkap}
                                {row.warga.kepalaKeluarga && (
                                  <Badge variant="secondary" className="ml-1 text-[9px] py-0">KK</Badge>
                                )}
                                <PotonganBadge potongan={potonganOf(row.warga)} />
                              </div>
                              <div className="text-[10px] text-muted-foreground">
                                {row.warga.noRumah ? `Rumah ${row.warga.noRumah}` : row.warga.nik}
                              </div>
                            </td>
                            {row.months.map((mo) => {
                              const t = mo.tagihan;
                              const isCurrent = isCurrentYear && mo.month === currentMonth;
                              return (
                                <td key={mo.month} className="p-1 text-center">
                                  {t ? (
                                    <button
                                      onClick={() => setActionTarget({ tagihan: t, action: t.status === "lunas" ? "batal" : "bayar" })}
                                      title={`${row.warga.namaLengkap} - ${BULAN_NAMA[mo.month - 1]} ${year} - ${t.status === "lunas" ? `Lunas (${formatRupiah(t.nominal)}). Klik untuk batalkan.` : `Belum bayar (${formatRupiah(t.nominal)}). Klik untuk lunasi.`}`}
                                      className={`h-8 w-8 rounded-md inline-flex items-center justify-center transition-all ${
                                        t.status === "lunas"
                                          ? "bg-emerald-500 hover:bg-emerald-600 text-white shadow-sm"
                                          : isCurrent
                                          ? "bg-rose-100 dark:bg-rose-950 hover:bg-rose-200 dark:hover:bg-rose-900 text-rose-500 ring-1 ring-rose-300"
                                          : "bg-rose-100 dark:bg-rose-950 hover:bg-rose-200 dark:hover:bg-rose-900 text-rose-500"
                                      }`}
                                    >
                                      {t.status === "lunas" ? (
                                        <CheckCircle2 className="h-4 w-4" />
                                      ) : (
                                        <XCircle className="h-4 w-4" />
                                      )}
                                    </button>
                                  ) : (
                                    <span className="inline-flex h-8 w-8 rounded-md bg-muted/40 items-center justify-center text-[10px] text-muted-foreground">—</span>
                                  )}
                                </td>
                              );
                            })}
                            <td className="px-2 py-2 text-center sticky right-0 z-10 bg-inherit border-l">
                              <div className="font-bold text-emerald-600">{row.paid}/12</div>
                              <div className="text-[10px] text-muted-foreground">
                                {formatRupiah(row.totalLunas)}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 bg-muted/60 font-semibold">
                        <td className="sticky left-0 z-10 px-3 py-2 bg-muted/60 border-r text-xs uppercase tracking-wide">
                          Total
                        </td>
                        {matrixTotals.map((t) => (
                          <td
                            key={t.month}
                            className="p-1 text-center align-middle"
                            title={`${BULAN_NAMA[t.month - 1]} ${year}: ${t.count} tagihan — lunas ${formatRupiah(t.lunas)}, belum ${formatRupiah(t.belum)}`}
                          >
                            {t.nominal > 0 ? (
                              <div className="leading-tight">
                                <div className="text-[10px] font-bold">{formatRupiah(t.nominal)}</div>
                                <div className="text-[9px] text-emerald-600">{formatRupiah(t.lunas)}</div>
                                <div className="text-[9px] text-rose-500">{formatRupiah(t.belum)}</div>
                              </div>
                            ) : (
                              <span className="text-[10px] text-muted-foreground">—</span>
                            )}
                          </td>
                        ))}
                        <td className="px-2 py-2 text-center sticky right-0 z-10 bg-muted/60 border-l">
                          <div className="font-bold text-xs">{formatRupiah(matrixTotalSemua)}</div>
                          <div className="text-[9px] text-emerald-600 leading-tight">
                            Lunas {formatRupiah(matrixTotalLunas)}
                          </div>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            )
          ) : (
            /* LIST VIEW */
            list.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Receipt className="h-10 w-10 mx-auto mb-2 opacity-40" />
                Belum ada tagihan. Klik "Input Tagihan" atau "Generate Massal" untuk memulai.
              </div>
            ) : visibleList.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Receipt className="h-10 w-10 mx-auto mb-2 opacity-40" />
                Tidak ada tagihan di Gang {filterGang} untuk filter yang dipilih.
              </div>
            ) : (
              <>
              {/* MOBILE: card per tagihan */}
              <div className="md:hidden space-y-2 max-h-[55vh] overflow-y-auto pr-1">
                {visibleList.map((t) => (
                  <div key={t.id} className="rounded-xl border bg-card p-3 shadow-sm">
                    {/* Header: warga + status */}
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm truncate">
                          {t.warga?.namaLengkap || "—"}
                          <PotonganBadge potongan={potonganById.get(t.wargaId) ?? 0} />
                        </div>
                        <div className="text-[10px] text-muted-foreground truncate">{t.warga?.nik}</div>
                      </div>
                      {t.status === "lunas" ? (
                        <Badge className="bg-emerald-500 hover:bg-emerald-600 gap-1 shrink-0">
                          <CheckCircle2 className="h-3 w-3" /> Lunas
                        </Badge>
                      ) : (
                        <Badge variant="destructive" className="gap-1 shrink-0">
                          <XCircle className="h-3 w-3" /> Belum
                        </Badge>
                      )}
                    </div>

                    {/* Body: jenis + periode */}
                    <div className="flex items-center justify-between gap-2 mb-2 text-xs">
                      <Badge variant="outline" className="text-[11px]">{t.jenisTagihan}</Badge>
                      <span className="text-muted-foreground">{BULAN_NAMA[t.bulan - 1]} {t.tahun}</span>
                    </div>

                    {/* Nominal (large) */}
                    <div className="text-lg font-bold mb-3">{formatRupiah(t.nominal)}</div>

                    {/* Actions */}
                    <div className="flex gap-1.5">
                      {t.status === "belum_bayar" ? (
                        <Button
                          size="sm"
                          onClick={() => setActionTarget({ tagihan: t, action: "bayar" })}
                          className="flex-1 gap-1.5 bg-emerald-500 hover:bg-emerald-600 h-9"
                        >
                          <CheckCircle2 className="h-4 w-4" /> Lunaskan
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setActionTarget({ tagihan: t, action: "batal" })}
                          className="flex-1 gap-1.5 text-amber-600 h-9"
                        >
                          <XCircle className="h-4 w-4" /> Batalkan
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEdit(t)}
                        disabled={t.status === "lunas"}
                        className="h-9 px-3"
                        title="Edit"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setDeleteId(t.id)}
                        className="h-9 px-3 text-red-600 hover:text-red-700"
                        title="Hapus"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* DESKTOP: keep table */}
              <div className="hidden md:block max-h-[55vh] overflow-y-auto rounded-md border scrollbar-thin">
                <Table>
                  <TableHeader className="sticky top-0 bg-background z-10">
                    <TableRow>
                      <TableHead className="w-[50px]">No</TableHead>
                      <TableHead>Warga</TableHead>
                      <TableHead>Jenis</TableHead>
                      <TableHead>Periode</TableHead>
                      <TableHead className="text-right">Nominal</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleList.map((t, i) => (
                      <TableRow key={t.id}>
                        <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                        <TableCell>
                          <div className="font-medium">
                            {t.warga?.namaLengkap || "—"}
                            <PotonganBadge potongan={potonganById.get(t.wargaId) ?? 0} />
                          </div>
                          <div className="text-xs text-muted-foreground">{t.warga?.nik}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">{t.jenisTagihan}</Badge>
                        </TableCell>
                        <TableCell className="text-sm whitespace-nowrap">
                          {BULAN_NAMA[t.bulan - 1]} {t.tahun}
                        </TableCell>
                        <TableCell className="text-right font-semibold whitespace-nowrap">
                          {formatRupiah(t.nominal)}
                        </TableCell>
                        <TableCell>
                          {t.status === "lunas" ? (
                            <Badge className="bg-emerald-500 hover:bg-emerald-600 gap-1">
                              <CheckCircle2 className="h-3 w-3" /> Lunas
                            </Badge>
                          ) : (
                            <Badge variant="destructive" className="gap-1">
                              <XCircle className="h-3 w-3" /> Belum
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          {t.status === "belum_bayar" ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setActionTarget({ tagihan: t, action: "bayar" })}
                              title="Tandai lunas"
                              className="text-emerald-600 hover:text-emerald-700"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setActionTarget({ tagihan: t, action: "batal" })}
                              title="Batalkan pembayaran"
                              className="text-amber-600 hover:text-amber-700"
                            >
                              <XCircle className="h-4 w-4" />
                            </Button>
                          )}
                          <Button variant="ghost" size="icon" onClick={() => openEdit(t)} title="Edit" disabled={t.status === "lunas"}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteId(t.id)}
                            title="Hapus"
                            className="text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              </>
            )
          )}

          {/* Per-jenis breakdown */}
          {stats && stats.perJenis.length > 0 && (
            <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {stats.perJenis.map((p) => {
                const rate = p.nominal > 0 ? Math.round((p.lunas / p.nominal) * 100) : 0;
                return (
                  <motion.div
                    key={p.jenis}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-lg border p-3 bg-muted/30"
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-medium text-sm">{p.jenis}</span>
                      <Badge variant="outline" className="text-[10px]">{p.count} tagihan</Badge>
                    </div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-muted-foreground">Terkumpul {rate}%</span>
                      <span className="font-semibold text-emerald-600">{formatRupiah(p.lunas)}</span>
                    </div>
                    <Progress value={rate} className="h-1.5" />
                    <div className="text-[10px] text-muted-foreground mt-1">
                      Belum: {formatRupiah(p.belum)} dari {formatRupiah(p.nominal)}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog Kelola Jenis Tagihan */}
      <Dialog open={jenisDialogOpen} onOpenChange={setJenisDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <div className="rounded-lg bg-violet-50 dark:bg-violet-950 p-2">
                <Tags className="h-4 w-4 text-violet-600" />
              </div>
              Kelola Jenis Tagihan
            </DialogTitle>
            <DialogDescription>
              Tambah jenis tagihan custom (mis: "Iuran Keagamaan", "Iuran Acara HUT RI"). Jenis yang sedang dipakai tagihan tidak bisa dihapus.
            </DialogDescription>
          </DialogHeader>

          {/* Form tambah */}
          <div className="flex gap-2">
            <Input
              placeholder="Nama jenis tagihan baru..."
              value={newJenis}
              onChange={(e) => setNewJenis(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !addingJenis && newJenis.trim()) handleAddJenis(); }}
              className="flex-1 h-10"
              maxLength={50}
              disabled={addingJenis}
              autoFocus
            />
            <Button
              onClick={handleAddJenis}
              disabled={addingJenis || !newJenis.trim()}
              className="gap-1.5 shadow-md bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 h-10 px-4 shrink-0"
            >
              {addingJenis ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              <span>Tambah</span>
            </Button>
          </div>

          {/* List of jenis */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-muted-foreground">
              {jenisList.length} jenis tagihan terdaftar
            </div>
            {jenisList.map((j) => {
              const usedCount = list.filter((t) => t.jenisTagihan === j).length;
              return (
                <div
                  key={j}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg border bg-card hover:bg-muted/30 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-sm truncate flex items-center gap-1.5">
                      <Tag className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="truncate">{j}</span>
                    </div>
                    {usedCount > 0 && (
                      <div className="text-[10px] text-muted-foreground mt-0.5">
                        Dipakai {usedCount} tagihan
                      </div>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0 text-muted-foreground hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
                    onClick={() => setJenisToDelete(j)}
                    disabled={deletingJenis === j}
                    title={usedCount > 0 ? `Sedang dipakai ${usedCount} tagihan — tidak bisa hapus` : `Hapus "${j}"`}
                    aria-label={`Hapus jenis ${j}`}
                  >
                    {deletingJenis === j ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>
              );
            })}
          </div>

          {/* Info note */}
          <div className="flex items-start gap-2 text-xs text-muted-foreground bg-muted/30 rounded-lg p-3">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              Perubahan disimpan otomatis ke database dan langsung tersinkron ke dropdown di form Input Tagihan, Generate Massal, dan Filter. Jenis yang sudah dipakai tagihan tidak bisa dihapus — hapus/ubah tagihan terkait dulu.
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Konfirmasi Hapus Jenis */}
      <AlertDialog open={!!jenisToDelete} onOpenChange={(o) => !o && setJenisToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Jenis Tagihan?</AlertDialogTitle>
            <AlertDialogDescription>
              Yakin ingin menghapus jenis <strong className="text-foreground">&quot;{jenisToDelete}&quot;</strong>?
              Tagihan yang sudah ada dengan jenis ini TIDAK akan terhapus — hanya pilihan di dropdown yang dihilangkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteJenis}
              disabled={!!deletingJenis}
              className="bg-red-600 hover:bg-red-700"
            >
              {deletingJenis ? "Menghapus..." : "Ya, Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Input Dialog */}
      <Dialog open={inputOpen} onOpenChange={setInputOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Tagihan" : "Input Tagihan Warga"}</DialogTitle>
            <DialogDescription>
              {editingId
                ? "Ubah data tagihan. Tagihan yang sudah lunas tidak bisa diubah."
                : "Buat tagihan iuran untuk warga. Nominal bisa custom per warga."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="wargaId">Warga *</Label>
              <Select value={form.wargaId} onValueChange={(v) => setForm({ ...form, wargaId: v })}>
                <SelectTrigger id="wargaId"><SelectValue placeholder="Pilih warga" /></SelectTrigger>
                <SelectContent>
                  {wargaList.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.namaLengkap} {w.noRumah ? `(Rumah ${w.noRumah})` : `(${w.nik})`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="jenisTagihan">Jenis Tagihan *</Label>
                <Select value={form.jenisTagihan} onValueChange={(v) => setForm({ ...form, jenisTagihan: v })}>
                  <SelectTrigger id="jenisTagihan"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {jenisList.map((j) => (
                      <SelectItem key={j} value={j}>{j}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="nominal">Nominal (Rp) *</Label>
                <Input
                  id="nominal"
                  type="number"
                  min="0"
                  value={form.nominal}
                  onChange={(e) => setForm({ ...form, nominal: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bulan">Bulan *</Label>
                <Select value={form.bulan} onValueChange={(v) => setForm({ ...form, bulan: v })}>
                  <SelectTrigger id="bulan"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {BULAN_NAMA.map((b, i) => (
                      <SelectItem key={i} value={String(i + 1)}>{b}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="tahun">Tahun *</Label>
                <Input
                  id="tahun"
                  type="number"
                  min="2020"
                  max="2100"
                  value={form.tahun}
                  onChange={(e) => setForm({ ...form, tahun: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="keterangan">Keterangan</Label>
              <Textarea
                id="keterangan"
                value={form.keterangan}
                onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
                rows={2}
                placeholder="Catatan tambahan..."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setInputOpen(false)}>Batal</Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Menyimpan..." : editingId ? "Simpan" : "Tambah Tagihan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bulk Generate Dialog */}
      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Generate Tagihan Massal</DialogTitle>
            <DialogDescription>
              Buat tagihan sekaligus — pilih <b>semua gang</b> atau <b>satu gang saja</b> (sesuai pembagian buku tagihan: D1/D2, D3/D4, dst). Warga yang sudah punya tagihan jenis+bulan sama akan dilewati.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleBulkGenerate} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="bulkJenis">Jenis Tagihan *</Label>
                <Select value={bulkForm.jenisTagihan} onValueChange={(v) => setBulkForm({ ...bulkForm, jenisTagihan: v })}>
                  <SelectTrigger id="bulkJenis"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {jenisList.map((j) => (
                      <SelectItem key={j} value={j}>{j}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="bulkNominal">Nominal (Rp) *</Label>
                <Input
                  id="bulkNominal"
                  type="number"
                  min="0"
                  value={bulkForm.nominal}
                  onChange={(e) => setBulkForm({ ...bulkForm, nominal: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bulkBulan">Bulan *</Label>
                <Select value={bulkForm.bulan} onValueChange={(v) => setBulkForm({ ...bulkForm, bulan: v })}>
                  <SelectTrigger id="bulkBulan"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {BULAN_NAMA.map((b, i) => (
                      <SelectItem key={i} value={String(i + 1)}>{b}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="bulkTahun">Tahun *</Label>
                <Input
                  id="bulkTahun"
                  type="number"
                  min="2020"
                  max="2100"
                  value={bulkForm.tahun}
                  onChange={(e) => setBulkForm({ ...bulkForm, tahun: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="bulkGang">Gang</Label>
              <Select value={bulkForm.gang} onValueChange={(v) => setBulkForm({ ...bulkForm, gang: v })}>
                <SelectTrigger id="bulkGang"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Gang — semua warga aktif ({wargaList.filter(w => w.status === "aktif").length} warga)</SelectItem>
                  {gangs.map(([g, n]) => (
                    <SelectItem key={g} value={g}>Gang {g} — {n} warga aktif</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Pilih <b>satu gang</b> untuk membuat tagihan hanya untuk warga di gang tersebut — cocok kalau penagihan dikerjakan per koordinator gang.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="bulkKeterangan">Keterangan (opsional)</Label>
              <Textarea
                id="bulkKeterangan"
                value={bulkForm.keterangan}
                onChange={(e) => setBulkForm({ ...bulkForm, keterangan: e.target.value })}
                rows={2}
                placeholder="Akan diterapkan ke semua tagihan yang dibuat"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="bulkStatus">Status Tagihan *</Label>
                <Select
                  value={bulkForm.status}
                  onValueChange={(v) => setBulkForm({ ...bulkForm, status: v as "belum_bayar" | "lunas" })}
                >
                  <SelectTrigger id="bulkStatus"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="belum_bayar">Belum Bayar</SelectItem>
                    <SelectItem value="lunas">Sudah Lunas</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {bulkForm.status === "lunas" && (
                <div className="space-y-2">
                  <Label htmlFor="bulkTanggalBayar">Tanggal Pembayaran *</Label>
                  <Input
                    id="bulkTanggalBayar"
                    type="date"
                    value={bulkForm.tanggalBayar}
                    onChange={(e) => setBulkForm({ ...bulkForm, tanggalBayar: e.target.value })}
                  />
                </div>
              )}
            </div>
            {bulkForm.status === "lunas" ? (
              <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 inline mr-1" />
                Akan membuat <span className="font-bold">{bulkCreateCount} tagihan SUDAH LUNAS</span>
                {bulkForm.gang !== "all" && <> untuk <span className="font-bold">Gang {bulkForm.gang}</span></>} dengan nominal {formatRupiah(Number(bulkForm.nominal) || 0)}/warga.
                {bulkPotonganCount > 0 && (
                  <>Ada <span className="font-bold">{bulkPotonganCount} warga berpotongan</span> — nominal otomatis dikurangi sesuai persentase{bulkBebasCount > 0 ? <> dan <span className="font-bold">{bulkBebasCount} warga bebas iuran</span> dilewati</> : null}. </>
                )}
                {bulkPotonganCount === 0 && bulkBebasCount > 0 && (
                  <><span className="font-bold">{bulkBebasCount} warga bebas iuran</span> (potongan 100%) dilewati. </>
                )}
                Pembayaran otomatis masuk ke Kas Vilkar Kosambi Blok D (kategori: {bulkForm.jenisTagihan}).
              </div>
            ) : (
              <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300">
                <XCircle className="h-3.5 w-3.5 inline mr-1" />
                Akan membuat <span className="font-bold">{bulkCreateCount} tagihan BELUM BAYAR</span>
                {bulkForm.gang !== "all" && <> untuk <span className="font-bold">Gang {bulkForm.gang}</span></>} dengan nominal {formatRupiah(Number(bulkForm.nominal) || 0)}/warga. Tandai lunas nanti via matriks/daftar.
                {bulkPotonganCount > 0 && (
                  <>Ada <span className="font-bold">{bulkPotonganCount} warga berpotongan</span> — nominal otomatis dikurangi sesuai persentase{bulkBebasCount > 0 ? <> dan <span className="font-bold">{bulkBebasCount} warga bebas iuran</span> dilewati</> : null}. </>
                )}
                {bulkPotonganCount === 0 && bulkBebasCount > 0 && (
                  <><span className="font-bold">{bulkBebasCount} warga bebas iuran</span> (potongan 100%) dilewati. </>
                )}
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBulkOpen(false)}>Batal</Button>
              <Button type="submit" disabled={saving} className="gap-1.5">
                <Zap className="h-4 w-4" />
                {saving ? "Generating..." : "Generate Sekarang"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bulk Delete Dialog */}
      <Dialog open={hapusOpen} onOpenChange={setHapusOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Hapus Tagihan Massal</DialogTitle>
            <DialogDescription>
              Menghapus tagihan yang sudah pernah dibuat (mis. hasil Generate Massal) — pilih <b>semua gang</b> atau <b>satu gang saja</b>. Hanya tagihan <b>BELUM BAYAR</b> yang dihapus; yang sudah lunas tidak tersentuh karena tercatat di kas.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="hapusJenis">Jenis Tagihan *</Label>
              <Select
                value={hapusForm.jenisTagihan}
                onValueChange={(v) => setHapusForm({ ...hapusForm, jenisTagihan: v })}
              >
                <SelectTrigger id="hapusJenis"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {jenisList.map((j) => (
                    <SelectItem key={j} value={j}>{j}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="hapusBulan">Bulan *</Label>
              <Select value={hapusForm.bulan} onValueChange={(v) => setHapusForm({ ...hapusForm, bulan: v })}>
                <SelectTrigger id="hapusBulan"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {BULAN_NAMA.map((b, i) => (
                    <SelectItem key={i} value={String(i + 1)}>{b}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="hapusTahun">Tahun *</Label>
              <Input
                id="hapusTahun"
                type="number"
                min="2020"
                max="2100"
                value={hapusForm.tahun}
                onChange={(e) => setHapusForm({ ...hapusForm, tahun: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="hapusGang">Gang</Label>
              <Select value={hapusForm.gang} onValueChange={(v) => setHapusForm({ ...hapusForm, gang: v })}>
                <SelectTrigger id="hapusGang"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Gang</SelectItem>
                  {gangs.map(([g, n]) => (
                    <SelectItem key={g} value={g}>Gang {g}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300">
            {hapusLoading ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Menghitung tagihan...
              </span>
            ) : hapusTargets.length === 0 ? (
              <>
                <XCircle className="h-3.5 w-3.5 inline mr-1" />
                Tidak ada tagihan BELUM BAYAR yang cocok — tidak ada yang perlu dihapus.
              </>
            ) : (
              <>
                <Trash2 className="h-3.5 w-3.5 inline mr-1" />
                Akan menghapus <span className="font-bold">{hapusTargets.length} tagihan BELUM BAYAR</span>
                {hapusForm.gang !== "all" && <> milik <span className="font-bold">Gang {hapusForm.gang}</span></>} —
                jenis {hapusForm.jenisTagihan}, {BULAN_NAMA[Number(hapusForm.bulan) - 1]} {hapusForm.tahun},
                total {formatRupiah(hapusTotalNominal)}. Tindakan ini tidak bisa dibatalkan.
              </>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setHapusOpen(false)}>Batal</Button>
            <Button
              type="button"
              variant="destructive"
              disabled={hapusLoading || hapusTargets.length === 0 || saving}
              onClick={() => setHapusConfirmOpen(true)}
              className="gap-1.5"
            >
              <Trash2 className="h-4 w-4" />
              Hapus Sekarang
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Konfirmasi hapus massal */}
      <AlertDialog open={hapusConfirmOpen} onOpenChange={setHapusConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Hapus {hapusTargets.length} Tagihan Belum Bayar?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {hapusForm.gang !== "all" ? `Gang ${hapusForm.gang} — ` : ""}
              Jenis {hapusForm.jenisTagihan}, {BULAN_NAMA[Number(hapusForm.bulan) - 1]} {hapusForm.tahun}.
              Semua tagihan belum bayar yang cocok akan dihapus permanen dan tidak bisa dikembalikan.
              Tagihan yang sudah lunas tidak terpengaruh.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkDelete}
              disabled={saving}
              className="bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-600"
            >
              {saving ? "Menghapus..." : "Ya, Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Action confirm (bayar/batal) */}
      <AlertDialog open={!!actionTarget} onOpenChange={(o) => !o && setActionTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {actionTarget?.action === "bayar" ? "Tandai Tagihan Lunas?" : "Batalkan Pembayaran?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {actionTarget && (
                <>
                  {actionTarget.action === "bayar" ? (
                    <>
                      Catat pembayaran tagihan <span className="font-semibold">{actionTarget.tagihan.warga?.namaLengkap}</span> —{" "}
                      <span className="font-semibold">{actionTarget.tagihan.jenisTagihan}</span> periode{" "}
                      <span className="font-semibold">{BULAN_NAMA[actionTarget.tagihan.bulan - 1]} {actionTarget.tagihan.tahun}</span>{" "}
                      sebesar <span className="font-semibold">{formatRupiah(actionTarget.tagihan.nominal)}</span>.
                      <br />Transaksi pemasukan akan otomatis dibuat di Kas Vilkar Kosambi Blok D.
                    </>
                  ) : (
                    <>
                      Batalkan pembayaran tagihan <span className="font-semibold">{actionTarget.tagihan.warga?.namaLengkap}</span> —{" "}
                      <span className="font-semibold">{actionTarget.tagihan.jenisTagihan}</span> periode{" "}
                      <span className="font-semibold">{BULAN_NAMA[actionTarget.tagihan.bulan - 1]} {actionTarget.tagihan.tahun}</span>?
                      <br />Transaksi kas terkait akan dihapus.
                    </>
                  )}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleAction}
              disabled={actionLoading}
              className={actionTarget?.action === "bayar" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-amber-600 hover:bg-amber-700"}
            >
              {actionLoading ? "Memproses..." : actionTarget?.action === "bayar" ? "Ya, Lunasi" : "Ya, Batalkan"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete confirm */}
      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus tagihan ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Tagihan akan dihapus permanen. Jika sudah lunas, transaksi kas terkait juga akan dihapus.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog Potongan Iuran — atur warga berpotongan / bebas iuran */}
      <Dialog open={potonganOpen} onOpenChange={setPotonganOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Percent className="h-4 w-4" /> Potongan Iuran Warga
            </DialogTitle>
            <DialogDescription>
              Atur warga yang bayar lebih murah atau tidak bayar iuran (mis. pengurus RT):
              <b>100</b> = bebas iuran (tidak dibuatkan tagihan saat Generate Massal), <b>1–99</b> = nominal
              tagihan dikurangi, <b>0</b> = bayar penuh. Tersimpan sebagai penanda di kolom Keterangan warga.
            </DialogDescription>
          </DialogHeader>

          {/* Terapkan potongan tersimpan ke tagihan lama yang belum disesuaikan */}
          <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-3 space-y-2">
            <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              Tagihan belum bayar yang dibuat <b>sebelum</b> potongan diatur masih bernominal penuh. Klik untuk
              menyesuaikan <b>semua tagihan BELUM BAYAR</b> warga berpotongan pada tahun {year}: potongan 1–99%
              mengurangi nominal, <b>100% (bebas iuran) menghapus</b> tagihan belum bayarnya — total per gang &amp;
              total semua langsung sesuai. Tagihan lunas tidak disentuh.
            </p>
            <Button
              size="sm"
              onClick={() => setSyncAllOpen(true)}
              disabled={syncAllRunning}
              className="w-full gap-1.5 bg-amber-500 hover:bg-amber-600 text-white"
            >
              {syncAllRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Terapkan Potongan ke Tagihan ({wargaList.filter((w) => potonganOf(w) > 0).length} warga)
            </Button>
            <AlertDialog open={syncAllOpen} onOpenChange={setSyncAllOpen}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Terapkan potongan ke tagihan?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Semua tagihan BELUM BAYAR milik {wargaList.filter((w) => potonganOf(w) > 0).length} warga
                    berpotongan pada tahun {year} akan disesuaikan: potongan 1–99% mengurangi nominal, 100%
                    (bebas iuran) menghapus tagihan belum bayarnya. Tagihan yang sudah lunas tidak terpengaruh.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={syncAllRunning}>Batal</AlertDialogCancel>
                  <AlertDialogAction
                    disabled={syncAllRunning}
                    className="bg-amber-500 hover:bg-amber-600 text-white"
                    onClick={async (e) => {
                      e.preventDefault();
                      setSyncAllRunning(true);
                      try {
                        const n = await terapkanSemuaPotongan();
                        fetchList();
                        onRefresh?.();
                        toast({
                          title: "Potongan diterapkan",
                          description:
                            n > 0
                              ? `${n} tagihan belum bayar disesuaikan/dihapus — total tagihan kini sesuai potongan`
                              : "Tidak ada tagihan yang perlu diubah",
                        });
                        setSyncAllOpen(false);
                      } catch (err) {
                        toast({
                          title: "Gagal",
                          description: err instanceof Error ? err.message : "Terjadi kesalahan",
                          variant: "destructive",
                        });
                      } finally {
                        setSyncAllRunning(false);
                      }
                    }}
                  >
                    {syncAllRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : "Ya, Terapkan"}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          <Input
            placeholder="Cari nama / NIK / gang..."
            value={potonganSearch}
            onChange={(e) => setPotonganSearch(e.target.value)}
          />
          <div className="max-h-[50vh] overflow-y-auto rounded-lg border divide-y">
            {wargaList
              .filter((w) => {
                const q = potonganSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  w.namaLengkap.toLowerCase().includes(q) ||
                  (w.nik || "").toLowerCase().includes(q) ||
                  gangOf(w).toLowerCase().includes(q)
                );
              })
              .map((w) => {
                const p0 = potonganOf(w);
                return (
                  <div key={w.id} className="flex items-center gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">
                        {w.namaLengkap}
                        {w.status !== "aktif" && (
                          <span className="ml-1 text-xs text-muted-foreground">(nonaktif)</span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        Gang {gangOf(w) || "-"} · {w.noRumah || w.nik}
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
                      value={potonganDraft[w.id] ?? String(p0)}
                      onChange={(e) => setPotonganDraft((prev) => ({ ...prev, [w.id]: e.target.value }))}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 px-2 text-xs shrink-0"
                      disabled={potonganSavingId === w.id}
                      onClick={() => simpanPotongan(w)}
                    >
                      {potonganSavingId === w.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Simpan"}
                    </Button>
                  </div>
                );
              })}
            {wargaList.length === 0 && (
              <p className="text-sm text-muted-foreground p-3">Belum ada data warga.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPotonganOpen(false)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Lunas Massal — tandai tagihan belum bayar jadi lunas (kas otomatis bertambah) */}
      <Dialog open={lunasOpen} onOpenChange={setLunasOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Lunas Massal</DialogTitle>
            <DialogDescription>
              Tandai semua tagihan <b>BELUM BAYAR</b> pada bulan &amp; gang terpilih sebagai <b>SUDAH LUNAS</b> —
              misal setelah uang iuran dari satu gang terkumpul. Setiap tagihan otomatis dibuatkan
              <b> transaksi kas masuk</b> senilai nominal tagihan, jadi <b>saldo kas langsung bertambah</b>.
              Yang sudah lunas tidak diutak-atik. Salah klik bisa dibatalkan: klik sel tagihan sekali lagi.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="lunasJenis">Jenis Tagihan *</Label>
              <Select
                value={lunasForm.jenisTagihan}
                onValueChange={(v) => setLunasForm({ ...lunasForm, jenisTagihan: v })}
              >
                <SelectTrigger id="lunasJenis"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {jenisList.map((j) => (
                    <SelectItem key={j} value={j}>{j}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="lunasBulan">Bulan *</Label>
              <Select value={lunasForm.bulan} onValueChange={(v) => setLunasForm({ ...lunasForm, bulan: v })}>
                <SelectTrigger id="lunasBulan"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {BULAN_NAMA.map((b, i) => (
                    <SelectItem key={i} value={String(i + 1)}>{b}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="lunasTahun">Tahun *</Label>
              <Input
                id="lunasTahun"
                type="number"
                min="2020"
                max="2100"
                value={lunasForm.tahun}
                onChange={(e) => setLunasForm({ ...lunasForm, tahun: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="lunasGang">Gang</Label>
              <Select value={lunasForm.gang} onValueChange={(v) => setLunasForm({ ...lunasForm, gang: v })}>
                <SelectTrigger id="lunasGang"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Gang</SelectItem>
                  {gangs.map(([g, n]) => (
                    <SelectItem key={g} value={g}>Gang {g}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 col-span-2">
              <Label htmlFor="lunasTanggal">Tanggal Pembayaran (untuk buku kas)</Label>
              <Input
                id="lunasTanggal"
                type="date"
                value={lunasForm.tanggalBayar}
                onChange={(e) => setLunasForm({ ...lunasForm, tanggalBayar: e.target.value })}
              />
            </div>
          </div>
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            {lunasLoading ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Menghitung tagihan...
              </span>
            ) : lunasTargets.length === 0 ? (
              <>
                <XCircle className="h-3.5 w-3.5 inline mr-1" />
                Tidak ada tagihan BELUM BAYAR yang cocok — semua sudah lunas atau belum ada tagihannya.
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 inline mr-1" />
                Akan melunasi <span className="font-bold">{lunasTargets.length} tagihan</span>
                {lunasForm.gang !== "all" && <> milik <span className="font-bold">Gang {lunasForm.gang}</span></>} —
                jenis {lunasForm.jenisTagihan}, {BULAN_NAMA[Number(lunasForm.bulan) - 1]} {lunasForm.tahun}.
                Kas akan bertambah <span className="font-bold">{formatRupiah(lunasTotalNominal)}</span> ({lunasTargets.length} transaksi masuk).
              </>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setLunasOpen(false)}>Batal</Button>
            <Button
              type="button"
              disabled={lunasLoading || lunasTargets.length === 0 || saving}
              onClick={handleLunasMassal}
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              Tandai Lunas ({lunasTargets.length})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
