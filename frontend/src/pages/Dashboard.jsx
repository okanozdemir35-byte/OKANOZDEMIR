import React, { useEffect, useState } from "react";
import api from "@/lib/api";
import { PageHeader } from "@/components/app/PageHeader";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { scoreClass, scoreLabel } from "@/lib/score";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  PieChart, Pie, Cell, Legend,
} from "recharts";
import { Users, ClipboardText, TrendDown, ChartPieSlice } from "@phosphor-icons/react";

const COLORS = ["#1E3A8A", "#0EA5E9", "#059669", "#D97706", "#DC2626", "#7C3AED"];

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [year, setYear] = useState(null);
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    (async () => {
      const s = await api.get("/settings");
      setSettings(s.data);
      const y = s.data.active_year;
      setYear(y);
    })();
  }, []);

  useEffect(() => {
    if (!year) return;
    (async () => {
      const r = await api.get("/dashboard", { params: { year } });
      setData(r.data);
    })();
  }, [year]);

  if (!data) return <div className="text-slate-500 text-sm">Yükleniyor…</div>;

  const kpis = [
    { label: "Toplam Personel", value: data.total_personnel, icon: Users, tone: "bg-slate-900" },
    { label: "Yönetici Değerlendirme", value: `${data.yonetici_completion}%`, sub: `${data.yonetici_done}/${data.total_personnel}`, icon: ClipboardText, tone: "bg-blue-800" },
    { label: "İK Değerlendirme", value: `${data.ik_completion}%`, sub: `${data.ik_done}/${data.total_personnel}`, icon: ChartPieSlice, tone: "bg-emerald-700" },
    { label: "Düşük Performans", value: data.low_performance.length, sub: `Eşik: ${data.threshold}`, icon: TrendDown, tone: "bg-red-700" },
  ];

  const years = [];
  const cy = new Date().getFullYear();
  for (let i = cy + 1; i >= cy - 3; i--) years.push(i);

  return (
    <div>
      <PageHeader title="Dashboard" subtitle="İK genel performans dağılımı ve tamamlanma oranları">
        <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
          <SelectTrigger className="w-32" data-testid="dashboard-year">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
          </SelectContent>
        </Select>
      </PageHeader>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {kpis.map((k) => (
          <div key={k.label} className="stat-card flex items-center gap-4" data-testid={`kpi-${k.label}`}>
            <div className={`w-12 h-12 rounded-lg ${k.tone} text-white grid place-items-center`}>
              <k.icon size={22} weight="bold" />
            </div>
            <div className="min-w-0">
              <div className="text-xs uppercase tracking-widest text-slate-500 font-semibold">{k.label}</div>
              <div className="text-2xl font-bold text-slate-900 font-[Manrope]">{k.value}</div>
              {k.sub && <div className="text-xs text-slate-500 mt-0.5">{k.sub}</div>}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-semibold text-slate-800">Müdürlük Ortalama Nihai Skor</h3>
            <span className="text-xs text-slate-500">{data.dep_avg.length} müdürlük</span>
          </div>
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={data.dep_avg} margin={{ top: 10, right: 10, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="mudurluk" tick={{ fill: "#334155", fontSize: 12 }} interval={0} angle={-15} textAnchor="end" height={60} />
                <YAxis domain={[0, 100]} tick={{ fill: "#334155", fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="avg" fill="#1E3A8A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-base font-semibold text-slate-800 mb-3">Yaka Bazlı Dağılım</h3>
          <div className="h-72">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={data.yaka_avg} dataKey="count" nameKey="yaka" outerRadius={90} label={(x) => x.yaka}>
                  {data.yaka_avg.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-semibold text-slate-800">Düşük Performanslı Personel</h3>
          <span className="text-xs text-slate-500">Eşik: {data.threshold} · {data.low_performance.length} kişi</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="py-2 pr-4">Sicil</th>
                <th className="py-2 pr-4">Ad Soyad</th>
                <th className="py-2 pr-4">Müdürlük</th>
                <th className="py-2 pr-4">Yaka</th>
                <th className="py-2 pr-4">Nihai Skor</th>
              </tr>
            </thead>
            <tbody>
              {data.low_performance.length === 0 && (
                <tr><td colSpan={5} className="py-6 text-center text-slate-400">Düşük performanslı personel yok.</td></tr>
              )}
              {data.low_performance.map((p) => (
                <tr key={p.sicil_no} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="py-2 pr-4 font-mono text-slate-700">{p.sicil_no}</td>
                  <td className="py-2 pr-4 text-slate-900">{p.ad_soyad}</td>
                  <td className="py-2 pr-4 text-slate-600">{p.mudurluk}</td>
                  <td className="py-2 pr-4 text-slate-600">{p.yaka}</td>
                  <td className="py-2 pr-4">
                    <span className={`score-chip ${scoreClass(p.final)}`}>{scoreLabel(p.final)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
