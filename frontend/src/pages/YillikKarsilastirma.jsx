import React, { useState } from "react";
import api, { formatApiError } from "@/lib/api";
import { PageHeader } from "@/components/app/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import { scoreClass, scoreLabel } from "@/lib/score";

export default function YillikKarsilastirma() {
  const [sicil, setSicil] = useState("");
  const [data, setData] = useState(null);

  const fetchIt = async () => {
    try {
      const list = await api.get("/personnel", { params: { q: sicil.trim() } });
      const match = list.data.find((p) => p.sicil_no === sicil.trim());
      if (!match) { toast.error("Personel bulunamadı"); return; }
      const r = await api.get(`/personnel/${match.id}/yearly`);
      setData(r.data);
    } catch (e) { toast.error(formatApiError(e)); }
  };

  return (
    <div>
      <PageHeader title="Yıllık Karşılaştırma" subtitle="Personelin geçmiş yıllara ait nihai skorları" />

      <Card className="p-4 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end">
          <div>
            <Label>Sicil No</Label>
            <div className="relative">
              <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input value={sicil} onChange={(e) => setSicil(e.target.value)} className="pl-9"
                     onKeyDown={(e) => e.key === "Enter" && fetchIt()} data-testid="yc-sicil" />
            </div>
          </div>
          <Button onClick={fetchIt} className="bg-[#1E3A8A] hover:bg-[#1E40AF]" data-testid="yc-fetch">Getir</Button>
        </div>
      </Card>

      {data && (
        <>
          <Card className="p-5 mb-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="text-xs uppercase tracking-widest text-slate-500 font-semibold">Personel</div>
                <div className="text-xl font-bold text-slate-900">{data.personel.ad_soyad}</div>
                <div className="text-sm text-slate-500">Sicil {data.personel.sicil_no} · {data.personel.mudurluk} · {data.personel.yaka}</div>
              </div>
            </div>
            <div className="h-72">
              <ResponsiveContainer>
                <BarChart data={data.history} margin={{ top: 10, right: 10, left: 0, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="year" tick={{ fill: "#334155", fontSize: 12 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: "#334155", fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="yonetici_score" name="Yönetici" fill="#1E3A8A" radius={[4,4,0,0]} />
                  <Bar dataKey="ik_score" name="İK" fill="#0EA5E9" radius={[4,4,0,0]} />
                  <Bar dataKey="final_score" name="Nihai" fill="#059669" radius={[4,4,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="text-base font-semibold text-slate-800 mb-3">Detay Tablo</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-4">Yıl</th>
                  <th className="py-2 pr-4">Yönetici Skoru</th>
                  <th className="py-2 pr-4">İK Skoru</th>
                  <th className="py-2 pr-4">Nihai Skor</th>
                </tr>
              </thead>
              <tbody>
                {data.history.length === 0 && (
                  <tr><td colSpan={4} className="py-6 text-center text-slate-400">Kayıt yok</td></tr>
                )}
                {data.history.map((row) => (
                  <tr key={row.year} className="border-b border-slate-100">
                    <td className="py-2 pr-4 font-mono text-slate-800">{row.year}</td>
                    <td className="py-2 pr-4"><span className={`score-chip ${scoreClass(row.yonetici_score)}`}>{scoreLabel(row.yonetici_score)}</span></td>
                    <td className="py-2 pr-4"><span className={`score-chip ${scoreClass(row.ik_score)}`}>{scoreLabel(row.ik_score)}</span></td>
                    <td className="py-2 pr-4"><span className={`score-chip ${scoreClass(row.final_score)}`}>{scoreLabel(row.final_score)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
