import React, { useEffect, useMemo, useState } from "react";
import api, { formatApiError } from "@/lib/api";
import { PageHeader } from "@/components/app/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { FloppyDisk, User } from "@phosphor-icons/react";
import { scoreClass, scoreLabel } from "@/lib/score";

export default function Degerlendirme() {
  const { user } = useAuth();
  const isIK = user?.role === "IK";
  const [personnel, setPersonnel] = useState([]);
  const [deps, setDeps] = useState([]);
  const [depFilter, setDepFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const [year, setYear] = useState(new Date().getFullYear());
  const [type, setType] = useState(isIK ? "ik" : "yonetici");
  const [criteria, setCriteria] = useState([]);
  const [scores, setScores] = useState({});
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [existingEvals, setExistingEvals] = useState({}); // key type -> eval

  useEffect(() => {
    (async () => {
      const [p, d, s] = await Promise.all([api.get("/personnel"), api.get("/departments"), api.get("/settings")]);
      setPersonnel(p.data);
      setDeps(d.data);
      setYear(s.data.active_year);
    })();
  }, []);

  const filteredList = useMemo(() => {
    if (depFilter === "all") return personnel;
    return personnel.filter((p) => p.mudurluk === depFilter);
  }, [personnel, depFilter]);

  useEffect(() => {
    if (!selected) return;
    (async () => {
      const r = await api.get("/criteria", { params: { type, yaka: selected.yaka, year } });
      const crits = r.data.length > 0 ? r.data[0].criteria : [];
      setCriteria(crits);
      const ev = await api.get("/evaluations", { params: { personel_id: selected.id, year } });
      const byType = {};
      for (const e of ev.data) byType[e.type] = e;
      setExistingEvals(byType);
      const cur = byType[type];
      if (cur) {
        const map = {};
        cur.scores.forEach((s) => { map[s.name] = s.score; });
        setScores(map);
        setComment(cur.comment || "");
      } else {
        setScores({});
        setComment("");
      }
    })();
  }, [selected, type, year]);

  const totalW = criteria.reduce((a, b) => a + Number(b.weight || 0), 0);
  const liveScore = useMemo(() => {
    if (criteria.length === 0 || totalW <= 0) return 0;
    let sum = 0;
    for (const c of criteria) {
      const s = Number(scores[c.name] || 0);
      sum += (s * 20) * (Number(c.weight) / totalW);
    }
    return Math.round(sum * 100) / 100;
  }, [scores, criteria, totalW]);

  const canEditType = (t) => {
    if (t === "ik") return isIK;
    return true;
  };

  const save = async () => {
    if (!selected) return;
    if (criteria.length === 0) return toast.error("Bu yaka için kriter tanımlı değil");
    const missing = criteria.filter((c) => !scores[c.name]);
    if (missing.length > 0) return toast.error(`${missing.length} kriter puanlanmadı`);
    if (!canEditType(type)) return toast.error("Bu değerlendirmeye yetkiniz yok");
    setSaving(true);
    try {
      const payload = {
        personel_id: selected.id, year, type,
        scores: criteria.map((c) => ({ name: c.name, weight: c.weight, score: Number(scores[c.name]) })),
        comment,
      };
      const r = await api.post("/evaluations", payload);
      toast.success(`Kaydedildi · Skor: ${r.data.weighted_score}`);
      setExistingEvals({ ...existingEvals, [type]: { ...payload, weighted_score: r.data.weighted_score } });
    } catch (e) { toast.error(formatApiError(e)); }
    setSaving(false);
  };

  return (
    <div>
      <PageHeader
        title="Değerlendirme"
        subtitle="Personel seç → Yakaya ait kriterleri 1-5 arası puanla → Ağırlıklı skoru canlı gör"
      >
        <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            {[year + 1, year, year - 1, year - 2].map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
          </SelectContent>
        </Select>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6">
        {/* Left: personnel list */}
        <Card className="p-4 h-fit">
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs uppercase tracking-widest text-slate-500 font-semibold">Personel</div>
            <span className="text-xs text-slate-400">{filteredList.length}</span>
          </div>
          <Select value={depFilter} onValueChange={setDepFilter}>
            <SelectTrigger className="mb-3"><SelectValue placeholder="Müdürlük" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tüm Müdürlükler</SelectItem>
              {deps.map((d) => <SelectItem key={d.id} value={d.name}>{d.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="max-h-[520px] overflow-y-auto space-y-1 pr-1" data-testid="degerlendirme-list">
            {filteredList.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelected(p)}
                className={`w-full text-left px-3 py-2 rounded-md transition-colors flex items-start gap-2 ${
                  selected?.id === p.id ? "bg-[#1E3A8A] text-white" : "hover:bg-slate-100 text-slate-800"
                }`}
                data-testid={`personnel-${p.sicil_no}`}
              >
                <User size={16} className="mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{p.ad_soyad}</div>
                  <div className={`text-xs truncate ${selected?.id === p.id ? "text-blue-100" : "text-slate-500"}`}>
                    {p.sicil_no} · {p.yaka}
                  </div>
                </div>
              </button>
            ))}
            {filteredList.length === 0 && <div className="text-center py-6 text-slate-400 text-sm">Personel yok</div>}
          </div>
        </Card>

        {/* Right: evaluation form */}
        <Card className="p-6">
          {!selected ? (
            <div className="h-96 grid place-items-center text-slate-400 text-sm">Sol taraftan bir personel seçin.</div>
          ) : (
            <>
              <div className="flex items-start justify-between mb-4">
                <div>
                  <div className="text-xs uppercase tracking-widest text-slate-500 font-semibold">Değerlendirilen</div>
                  <div className="text-xl font-bold text-slate-900 mt-0.5">{selected.ad_soyad}</div>
                  <div className="text-sm text-slate-500">
                    Sicil {selected.sicil_no} · {selected.mudurluk} · <span className="font-semibold text-slate-700">{selected.yaka}</span>
                  </div>
                </div>
                <div className={`score-chip ${scoreClass(liveScore)} !text-base !px-4 !py-2`} data-testid="live-score">
                  Canlı Skor: {scoreLabel(liveScore)}
                </div>
              </div>

              <Tabs value={type} onValueChange={setType}>
                <TabsList>
                  <TabsTrigger value="yonetici" data-testid="eval-tab-yonetici">
                    Yönetici {existingEvals.yonetici && <span className="ml-1 text-emerald-600">●</span>}
                  </TabsTrigger>
                  <TabsTrigger value="ik" disabled={!isIK} data-testid="eval-tab-ik">
                    İK {existingEvals.ik && <span className="ml-1 text-emerald-600">●</span>}
                  </TabsTrigger>
                </TabsList>

                <TabsContent value={type} className="mt-4">
                  {criteria.length === 0 ? (
                    <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-3">
                      Bu yaka için <b>{type === "ik" ? "İK" : "Yönetici"}</b> kriteri tanımlı değil. Kriterler sayfasından ekleyin.
                    </div>
                  ) : (
                    <>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="text-left text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
                              <th className="py-2 pr-4">Kriter</th>
                              <th className="py-2 pr-4 w-24">Ağırlık %</th>
                              <th className="py-2 pr-4 w-36">Puan (1-5)</th>
                              <th className="py-2 pr-4 w-32">Ağırlıklı</th>
                            </tr>
                          </thead>
                          <tbody>
                            {criteria.map((c, i) => {
                              const s = Number(scores[c.name] || 0);
                              const wScore = totalW > 0 ? Math.round(((s * 20) * (Number(c.weight) / totalW)) * 100) / 100 : 0;
                              return (
                                <tr key={i} className="border-b border-slate-100">
                                  <td className="py-2 pr-4 text-slate-800">{c.name}</td>
                                  <td className="py-2 pr-4 text-slate-600">{c.weight}%</td>
                                  <td className="py-2 pr-4">
                                    <Select
                                      value={s ? String(s) : ""}
                                      onValueChange={(v) => setScores({ ...scores, [c.name]: Number(v) })}
                                      disabled={!canEditType(type)}
                                    >
                                      <SelectTrigger data-testid={`score-${i}`}><SelectValue placeholder="Seçin" /></SelectTrigger>
                                      <SelectContent>
                                        {[1, 2, 3, 4, 5].map((n) => (
                                          <SelectItem key={n} value={String(n)}>{n} — {["Yetersiz","Geliştirilmeli","Yeterli","İyi","Mükemmel"][n-1]}</SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </td>
                                  <td className="py-2 pr-4 font-mono text-slate-700">{wScore}</td>
                                </tr>
                              );
                            })}
                            <tr className="bg-slate-50">
                              <td className="py-2 pr-4 font-semibold text-slate-800">Toplam</td>
                              <td className="py-2 pr-4 font-semibold text-slate-800">{totalW}%</td>
                              <td></td>
                              <td className="py-2 pr-4 font-bold text-slate-900 font-mono">{liveScore}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      <div className="mt-4">
                        <Label>{type === "ik" ? "İK Yorumu" : "Yönetici Yorumu"}</Label>
                        <Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={4} className="mt-1"
                                  disabled={!canEditType(type)} data-testid="eval-comment" />
                      </div>

                      <div className="mt-4 flex justify-end">
                        <Button onClick={save} disabled={saving || !canEditType(type)} className="bg-[#1E3A8A] hover:bg-[#1E40AF]" data-testid="save-eval">
                          <FloppyDisk size={16} /> <span className="ml-1">{saving ? "Kaydediliyor…" : "Kaydet"}</span>
                        </Button>
                      </div>
                    </>
                  )}
                </TabsContent>
              </Tabs>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
