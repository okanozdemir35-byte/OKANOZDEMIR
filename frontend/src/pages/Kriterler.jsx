import React, { useEffect, useState } from "react";
import api, { formatApiError } from "@/lib/api";
import { PageHeader } from "@/components/app/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Plus, Trash, FloppyDisk, Warning } from "@phosphor-icons/react";
import { toast } from "sonner";

export default function Kriterler() {
  const [collars, setCollars] = useState([]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [yaka, setYaka] = useState("");
  const [type, setType] = useState("yonetici");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      const c = await api.get("/collars");
      setCollars(c.data);
      if (!yaka && c.data.length) setYaka(c.data[0].name);
      const s = await api.get("/settings");
      setYear(s.data.active_year);
    })();
    // eslint-disable-next-line
  }, []);

  useEffect(() => {
    if (!yaka) return;
    (async () => {
      const r = await api.get("/criteria", { params: { type, yaka, year } });
      if (r.data.length > 0) setItems(r.data[0].criteria || []);
      else setItems([]);
    })();
  }, [type, yaka, year]);

  const total = items.reduce((a, b) => a + Number(b.weight || 0), 0);
  const totalOk = Math.abs(total - 100) < 0.001;

  const addRow = () => setItems([...items, { name: "", weight: 0 }]);
  const removeRow = (i) => setItems(items.filter((_, k) => k !== i));
  const setRow = (i, field, val) => {
    const next = [...items];
    next[i] = { ...next[i], [field]: field === "weight" ? Number(val) : val };
    setItems(next);
  };

  const save = async () => {
    if (items.some((r) => !r.name.trim())) return toast.error("Kriter adı boş olamaz");
    setLoading(true);
    try {
      await api.put("/criteria", { yaka, type, year, criteria: items });
      toast.success(totalOk ? "Kaydedildi" : `Kaydedildi (ağırlık toplamı ${total}, %100 değil)`);
    } catch (e) { toast.error(formatApiError(e)); }
    setLoading(false);
  };

  return (
    <div>
      <PageHeader title="Kriter Yönetimi" subtitle="Yaka bazlı Yönetici ve İK kriter setleri (ağırlık toplamı %100)">
        <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[year + 1, year, year - 1, year - 2].map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
          </SelectContent>
        </Select>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6">
        <Card className="p-4 h-fit">
          <div className="text-xs uppercase tracking-widest text-slate-500 font-semibold mb-2">Yaka</div>
          <div className="space-y-1">
            {collars.map((c) => (
              <button
                key={c.id}
                onClick={() => setYaka(c.name)}
                className={`w-full text-left px-3 py-2 rounded-md text-sm transition-colors ${
                  yaka === c.name ? "bg-[#1E3A8A] text-white" : "text-slate-700 hover:bg-slate-100"
                }`}
                data-testid={`yaka-tab-${c.name}`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <Tabs value={type} onValueChange={setType}>
            <div className="flex items-center justify-between mb-4">
              <TabsList>
                <TabsTrigger value="yonetici" data-testid="tab-yonetici">Yönetici Kriterleri</TabsTrigger>
                <TabsTrigger value="ik" data-testid="tab-ik">İK Kriterleri</TabsTrigger>
              </TabsList>
              <div className="flex items-center gap-3">
                <div className={`text-sm font-semibold ${totalOk ? "text-emerald-700" : "text-amber-700"}`}>
                  {totalOk ? "✓ " : ""}Toplam: {total}%
                </div>
                <Button variant="outline" onClick={addRow} data-testid="add-criterion">
                  <Plus size={16} /> <span className="ml-1">Kriter Ekle</span>
                </Button>
                <Button onClick={save} disabled={loading} className="bg-[#1E3A8A] hover:bg-[#1E40AF]" data-testid="save-criteria">
                  <FloppyDisk size={16} /> <span className="ml-1">Kaydet</span>
                </Button>
              </div>
            </div>

            <TabsContent value={type}>
              {!totalOk && items.length > 0 && (
                <div className="flex items-center gap-2 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-3 mb-3">
                  <Warning size={18} weight="bold" /> Ağırlık toplamı %100 değil. Skor hesabında oranlar kullanılır ama %100 olması önerilir.
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
                      <th className="py-2 pr-4 w-10">#</th>
                      <th className="py-2 pr-4">Kriter Adı</th>
                      <th className="py-2 pr-4 w-40">Ağırlık (%)</th>
                      <th className="py-2 pr-4 w-16"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.length === 0 && (
                      <tr><td colSpan={4} className="py-6 text-center text-slate-400">Kriter yok, ekleyerek başlayın.</td></tr>
                    )}
                    {items.map((it, i) => (
                      <tr key={i} className="border-b border-slate-100">
                        <td className="py-2 pr-4 text-slate-500">{i + 1}</td>
                        <td className="py-2 pr-4">
                          <Input value={it.name} onChange={(e) => setRow(i, "name", e.target.value)} data-testid={`crit-name-${i}`} />
                        </td>
                        <td className="py-2 pr-4">
                          <Input type="number" min={0} max={100} value={it.weight}
                                 onChange={(e) => setRow(i, "weight", e.target.value)}
                                 data-testid={`crit-weight-${i}`} />
                        </td>
                        <td className="py-2 pr-4">
                          <button onClick={() => removeRow(i)} className="p-1.5 rounded hover:bg-red-100 text-red-700" data-testid={`crit-del-${i}`}>
                            <Trash size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </TabsContent>
          </Tabs>
        </Card>
      </div>
    </div>
  );
}
