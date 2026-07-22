import React, { useEffect, useState } from "react";
import api, { formatApiError } from "@/lib/api";
import { PageHeader } from "@/components/app/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Trash, Plus, FloppyDisk } from "@phosphor-icons/react";

export default function Ayarlar() {
  const [deps, setDeps] = useState([]);
  const [collars, setCollars] = useState([]);
  const [newDep, setNewDep] = useState("");
  const [newCollar, setNewCollar] = useState("");
  const [settings, setSettings] = useState({ yonetici_weight: 0.7, ik_weight: 0.3, active_year: new Date().getFullYear(), low_performance_threshold: 60 });

  const load = async () => {
    const [d, c, s] = await Promise.all([api.get("/departments"), api.get("/collars"), api.get("/settings")]);
    setDeps(d.data); setCollars(c.data); setSettings(s.data);
  };
  useEffect(() => { load(); }, []);

  const addDep = async () => {
    if (!newDep.trim()) return;
    try { await api.post("/departments", { name: newDep.trim() }); setNewDep(""); load(); toast.success("Eklendi"); }
    catch (e) { toast.error(formatApiError(e)); }
  };
  const removeDep = async (id) => {
    if (!window.confirm("Silinsin mi?")) return;
    await api.delete(`/departments/${id}`); load();
  };
  const addCollar = async () => {
    if (!newCollar.trim()) return;
    try { await api.post("/collars", { name: newCollar.trim() }); setNewCollar(""); load(); toast.success("Eklendi"); }
    catch (e) { toast.error(formatApiError(e)); }
  };
  const removeCollar = async (id) => {
    if (!window.confirm("Silinsin mi?")) return;
    await api.delete(`/collars/${id}`); load();
  };

  const saveSettings = async () => {
    try {
      await api.put("/settings", settings);
      toast.success("Ayarlar güncellendi");
    } catch (e) { toast.error(formatApiError(e)); }
  };

  const yon = Number(settings.yonetici_weight);
  const ik = Number(settings.ik_weight);
  const sumOk = Math.abs(yon + ik - 1) < 0.001;

  return (
    <div>
      <PageHeader title="Ayarlar" subtitle="Müdürlük, yaka, ağırlık ve aktif yıl">
        <Button onClick={saveSettings} className="bg-[#1E3A8A] hover:bg-[#1E40AF]" data-testid="save-settings">
          <FloppyDisk size={16} /> <span className="ml-1">Ayarları Kaydet</span>
        </Button>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <h3 className="text-base font-semibold text-slate-800 mb-4">Genel</h3>
          <div className="space-y-4">
            <div>
              <Label>Aktif Değerlendirme Yılı</Label>
              <Input type="number" value={settings.active_year}
                     onChange={(e) => setSettings({ ...settings, active_year: Number(e.target.value) })}
                     data-testid="settings-year" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Yönetici Ağırlığı (0-1)</Label>
                <Input type="number" step="0.01" min="0" max="1" value={settings.yonetici_weight}
                       onChange={(e) => setSettings({ ...settings, yonetici_weight: Number(e.target.value) })}
                       data-testid="settings-w-yonetici" />
              </div>
              <div>
                <Label>İK Ağırlığı (0-1)</Label>
                <Input type="number" step="0.01" min="0" max="1" value={settings.ik_weight}
                       onChange={(e) => setSettings({ ...settings, ik_weight: Number(e.target.value) })}
                       data-testid="settings-w-ik" />
              </div>
            </div>
            <div className={`text-sm ${sumOk ? "text-emerald-700" : "text-amber-700"}`}>
              Toplam: {(yon + ik).toFixed(2)} {sumOk ? "✓" : "· 1.00 olmalı"}
            </div>
            <div>
              <Label>Düşük Performans Eşiği (0-100)</Label>
              <Input type="number" min="0" max="100" value={settings.low_performance_threshold}
                     onChange={(e) => setSettings({ ...settings, low_performance_threshold: Number(e.target.value) })}
                     data-testid="settings-threshold" />
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-base font-semibold text-slate-800 mb-4">Müdürlükler</h3>
          <div className="flex gap-2 mb-3">
            <Input value={newDep} onChange={(e) => setNewDep(e.target.value)} placeholder="Yeni müdürlük" data-testid="new-dep" />
            <Button onClick={addDep} className="bg-[#1E3A8A] hover:bg-[#1E40AF]" data-testid="add-dep"><Plus size={16} /></Button>
          </div>
          <ul className="divide-y divide-slate-200 border border-slate-200 rounded-md">
            {deps.map((d) => (
              <li key={d.id} className="flex items-center justify-between px-3 py-2">
                <span className="text-sm text-slate-800">{d.name}</span>
                <button onClick={() => removeDep(d.id)} className="p-1 rounded hover:bg-red-100 text-red-700" data-testid={`del-dep-${d.name}`}>
                  <Trash size={14} />
                </button>
              </li>
            ))}
            {deps.length === 0 && <li className="px-3 py-3 text-sm text-slate-400 text-center">Kayıt yok</li>}
          </ul>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <h3 className="text-base font-semibold text-slate-800 mb-4">Yakalar</h3>
          <div className="flex gap-2 mb-3 max-w-md">
            <Input value={newCollar} onChange={(e) => setNewCollar(e.target.value)} placeholder="Yeni yaka" data-testid="new-collar" />
            <Button onClick={addCollar} className="bg-[#1E3A8A] hover:bg-[#1E40AF]" data-testid="add-collar"><Plus size={16} /></Button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {collars.map((c) => (
              <div key={c.id} className="flex items-center justify-between px-3 py-2 border border-slate-200 rounded-md">
                <span className="text-sm text-slate-800">{c.name}</span>
                <button onClick={() => removeCollar(c.id)} className="p-1 rounded hover:bg-red-100 text-red-700" data-testid={`del-collar-${c.name}`}>
                  <Trash size={14} />
                </button>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
