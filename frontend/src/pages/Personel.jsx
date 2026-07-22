import React, { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import api, { formatApiError } from "@/lib/api";
import { PageHeader } from "@/components/app/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger, DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { Plus, MagnifyingGlass, DownloadSimple, UploadSimple, PencilSimple, Trash } from "@phosphor-icons/react";

const EMPTY = { sicil_no: "", ad_soyad: "", mudurluk: "", yaka: "", yonetici_email: "" };

export default function Personel() {
  const { user } = useAuth();
  const isIK = user?.role === "IK";
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState("");
  const [mudurluk, setMudurluk] = useState("all");
  const [yaka, setYaka] = useState("all");
  const [deps, setDeps] = useState([]);
  const [collars, setCollars] = useState([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [pasted, setPasted] = useState("");

  const load = async () => {
    const params = {};
    if (q) params.q = q;
    if (mudurluk !== "all") params.mudurluk = mudurluk;
    if (yaka !== "all") params.yaka = yaka;
    const r = await api.get("/personnel", { params });
    setRows(r.data);
  };

  useEffect(() => {
    (async () => {
      const [d, c] = await Promise.all([api.get("/departments"), api.get("/collars")]);
      setDeps(d.data); setCollars(c.data);
    })();
  }, []);

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [q, mudurluk, yaka]);

  const openCreate = () => { setForm(EMPTY); setEditingId(null); setDialogOpen(true); };
  const openEdit = (p) => { setForm({ ...p }); setEditingId(p.id); setDialogOpen(true); };

  const save = async () => {
    try {
      if (editingId) {
        await api.patch(`/personnel/${editingId}`, form);
        toast.success("Personel güncellendi");
      } else {
        await api.post("/personnel", form);
        toast.success("Personel eklendi");
      }
      setDialogOpen(false);
      load();
    } catch (e) { toast.error(formatApiError(e)); }
  };

  const remove = async (p) => {
    if (!window.confirm(`${p.ad_soyad} silinsin mi?`)) return;
    try {
      await api.delete(`/personnel/${p.id}`);
      toast.success("Silindi");
      load();
    } catch (e) { toast.error(formatApiError(e)); }
  };

  const parsePastedTable = (text) => {
    const lines = text.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length === 0) return [];
    let start = 0;
    // Detect header (contains 'sicil' or 'ad')
    if (/sicil|ad\s*soyad/i.test(lines[0])) start = 1;
    return lines.slice(start).map((ln) => {
      const parts = ln.split(/\t|;|,/).map((s) => s.trim());
      return {
        sicil_no: parts[0] || "",
        ad_soyad: parts[1] || "",
        mudurluk: parts[2] || "",
        yaka: parts[3] || "",
        yonetici_email: (parts[4] || "").toLowerCase(),
      };
    }).filter((r) => r.sicil_no && r.ad_soyad);
  };

  const handleFile = async (file) => {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const json = XLSX.utils.sheet_to_json(ws, { defval: "" });
    const rows = json.map((r) => ({
      sicil_no: String(r["Sicil No"] || r["sicil_no"] || r["Sicil"] || "").trim(),
      ad_soyad: String(r["Ad Soyad"] || r["ad_soyad"] || r["Ad"] || "").trim(),
      mudurluk: String(r["Müdürlük"] || r["mudurluk"] || r["Mudurluk"] || "").trim(),
      yaka: String(r["Yaka"] || r["yaka"] || "").trim(),
      yonetici_email: String(r["Yönetici"] || r["yonetici_email"] || r["Yonetici"] || "").trim().toLowerCase(),
    })).filter((r) => r.sicil_no && r.ad_soyad);
    if (rows.length === 0) { toast.error("Dosyada geçerli satır yok"); return; }
    try {
      const res = await api.post("/personnel/bulk", { rows });
      toast.success(`İçe aktarma tamamlandı: ${res.data.inserted} yeni, ${res.data.updated} güncelleme`);
      setImportOpen(false); load();
    } catch (e) { toast.error(formatApiError(e)); }
  };

  const doPastedImport = async () => {
    const rows = parsePastedTable(pasted);
    if (rows.length === 0) { toast.error("Yapıştırılan tablo boş veya geçersiz"); return; }
    try {
      const res = await api.post("/personnel/bulk", { rows });
      toast.success(`İçe aktarma tamamlandı: ${res.data.inserted} yeni, ${res.data.updated} güncelleme`);
      setImportOpen(false); setPasted(""); load();
    } catch (e) { toast.error(formatApiError(e)); }
  };

  const exportXlsx = () => {
    const data = rows.map((r) => ({
      "Sicil No": r.sicil_no,
      "Ad Soyad": r.ad_soyad,
      "Müdürlük": r.mudurluk,
      "Yaka": r.yaka,
      "Yönetici E-posta": r.yonetici_email || "",
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Personel");
    XLSX.writeFile(wb, `personel-${new Date().toISOString().slice(0,10)}.xlsx`);
  };

  const filtered = useMemo(() => rows, [rows]);

  return (
    <div>
      <PageHeader title="Personel Yönetimi" subtitle={`${rows.length} personel · 2800 satır kapasitesi`}>
        <Button variant="outline" onClick={exportXlsx} data-testid="export-personnel">
          <DownloadSimple size={16} /> <span className="ml-2">Excel Dışa Aktar</span>
        </Button>
        {isIK && (
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)} data-testid="import-personnel">
              <UploadSimple size={16} /> <span className="ml-2">İçe Aktar</span>
            </Button>
            <Button className="bg-[#1E3A8A] hover:bg-[#1E40AF]" onClick={openCreate} data-testid="add-personnel">
              <Plus size={16} /> <span className="ml-2">Yeni Personel</span>
            </Button>
          </>
        )}
      </PageHeader>

      <Card className="p-4 mb-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="relative">
            <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input placeholder="Sicil no / Ad soyad ara..." value={q} onChange={(e) => setQ(e.target.value)}
                   className="pl-9" data-testid="search-personnel" />
          </div>
          <Select value={mudurluk} onValueChange={setMudurluk}>
            <SelectTrigger data-testid="filter-mudurluk"><SelectValue placeholder="Müdürlük" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tüm Müdürlükler</SelectItem>
              {deps.map((d) => <SelectItem key={d.id} value={d.name}>{d.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={yaka} onValueChange={setYaka}>
            <SelectTrigger data-testid="filter-yaka"><SelectValue placeholder="Yaka" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tüm Yakalar</SelectItem>
              {collars.map((c) => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="personnel-table">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-slate-500 bg-slate-50 border-b border-slate-200">
                <th className="py-3 px-4">Sicil No</th>
                <th className="py-3 px-4">Ad Soyad</th>
                <th className="py-3 px-4">Müdürlük</th>
                <th className="py-3 px-4">Yaka</th>
                <th className="py-3 px-4">Yönetici</th>
                {isIK && <th className="py-3 px-4 w-24">İşlem</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={isIK ? 6 : 5} className="py-8 text-center text-slate-400">Sonuç yok</td></tr>
              )}
              {filtered.map((p) => (
                <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                  <td className="py-2.5 px-4 font-mono text-slate-700">{p.sicil_no}</td>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{p.ad_soyad}</td>
                  <td className="py-2.5 px-4 text-slate-600">{p.mudurluk}</td>
                  <td className="py-2.5 px-4 text-slate-600">{p.yaka}</td>
                  <td className="py-2.5 px-4 text-slate-600 text-xs">{p.yonetici_email || "—"}</td>
                  {isIK && (
                    <td className="py-2.5 px-4">
                      <div className="flex gap-1">
                        <button onClick={() => openEdit(p)} className="p-1.5 rounded hover:bg-slate-200 text-slate-700" title="Düzenle" data-testid={`edit-${p.sicil_no}`}>
                          <PencilSimple size={16} />
                        </button>
                        <button onClick={() => remove(p)} className="p-1.5 rounded hover:bg-red-100 text-red-700" title="Sil" data-testid={`delete-${p.sicil_no}`}>
                          <Trash size={16} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg bg-white">
          <DialogHeader>
            <DialogTitle>{editingId ? "Personeli Düzenle" : "Yeni Personel"}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-1">
              <Label>Sicil No</Label>
              <Input value={form.sicil_no} onChange={(e) => setForm({ ...form, sicil_no: e.target.value })} data-testid="form-sicil" />
            </div>
            <div className="col-span-1">
              <Label>Ad Soyad</Label>
              <Input value={form.ad_soyad} onChange={(e) => setForm({ ...form, ad_soyad: e.target.value })} data-testid="form-name" />
            </div>
            <div className="col-span-1">
              <Label>Müdürlük</Label>
              <Select value={form.mudurluk} onValueChange={(v) => setForm({ ...form, mudurluk: v })}>
                <SelectTrigger data-testid="form-mudurluk"><SelectValue placeholder="Seçin" /></SelectTrigger>
                <SelectContent>
                  {deps.map((d) => <SelectItem key={d.id} value={d.name}>{d.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-1">
              <Label>Yaka</Label>
              <Select value={form.yaka} onValueChange={(v) => setForm({ ...form, yaka: v })}>
                <SelectTrigger data-testid="form-yaka"><SelectValue placeholder="Seçin" /></SelectTrigger>
                <SelectContent>
                  {collars.map((c) => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <Label>Yönetici E-postası</Label>
              <Input type="email" value={form.yonetici_email || ""} onChange={(e) => setForm({ ...form, yonetici_email: e.target.value })} data-testid="form-manager" />
              <div className="text-xs text-slate-500 mt-1">Yönetici, e-posta ile eşleştirilir.</div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>İptal</Button>
            <Button onClick={save} className="bg-[#1E3A8A] hover:bg-[#1E40AF]" data-testid="form-save">Kaydet</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-2xl bg-white">
          <DialogHeader>
            <DialogTitle>Personel İçe Aktar</DialogTitle>
            <DialogDescription>
              Excel/CSV dosyası yükleyin veya tablo verinizi doğrudan yapıştırın. Sicil No mevcutsa güncellenir.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Excel / CSV Dosyası</Label>
              <Input type="file" accept=".xlsx,.xls,.csv"
                     onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
                     data-testid="import-file" />
              <div className="text-xs text-slate-500 mt-1">
                Kolonlar: <code>Sicil No | Ad Soyad | Müdürlük | Yaka | Yönetici</code>
              </div>
            </div>
            <div className="border-t pt-3">
              <Label>Veya Yapıştır (Tab / virgül / noktalı virgül ayrılmış)</Label>
              <textarea
                value={pasted} onChange={(e) => setPasted(e.target.value)}
                rows={8} className="w-full mt-1 border border-slate-200 rounded-md p-2 text-sm font-mono"
                placeholder={"Sicil No\tAd Soyad\tMüdürlük\tYaka\tYönetici\n1005\tAli Vural\tÜretim Müdürlüğü\tMavi Yaka\tyonetici@sirket.com"}
                data-testid="import-paste"
              />
              <div className="flex justify-end mt-2">
                <Button onClick={doPastedImport} className="bg-[#1E3A8A] hover:bg-[#1E40AF]" data-testid="import-paste-btn">Yapıştırılanı Aktar</Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
