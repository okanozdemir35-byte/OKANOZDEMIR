import React, { useEffect, useMemo, useState } from "react";
import api, { formatApiError } from "@/lib/api";
import { PageHeader } from "@/components/app/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Printer, MagnifyingGlass } from "@phosphor-icons/react";
import { scoreClass, scoreLabel } from "@/lib/score";

function Table({ title, evalDoc }) {
  if (!evalDoc) {
    return (
      <>
        <h2>{title}</h2>
        <table><tbody><tr><td style={{ textAlign: "center", padding: "16px" }}>Değerlendirme henüz yapılmadı.</td></tr></tbody></table>
      </>
    );
  }
  const totalW = (evalDoc.scores || []).reduce((a, b) => a + Number(b.weight || 0), 0);
  return (
    <>
      <h2>{title} <small style={{ fontWeight: 400, fontSize: "9pt" }}>· {evalDoc.evaluator_name || evalDoc.evaluator_email || ""}</small></h2>
      <table>
        <thead>
          <tr>
            <th style={{ width: "42%" }}>Kriter</th>
            <th style={{ width: "12%" }}>Ağırlık %</th>
            <th style={{ width: "12%" }}>Puan (1-5)</th>
            <th style={{ width: "16%" }}>Ağırlıklı Skor</th>
          </tr>
        </thead>
        <tbody>
          {(evalDoc.scores || []).map((s, i) => {
            const w = totalW > 0 ? (s.score * 20) * (Number(s.weight) / totalW) : 0;
            return (
              <tr key={i}>
                <td>{s.name}</td>
                <td>{s.weight}%</td>
                <td>{s.score}</td>
                <td>{w.toFixed(2)}</td>
              </tr>
            );
          })}
          <tr>
            <td colSpan={3} style={{ fontWeight: 700, background: "#f1f5f9" }}>Toplam Ağırlıklı Skor</td>
            <td style={{ fontWeight: 700, background: "#f1f5f9" }}>{Number(evalDoc.weighted_score).toFixed(2)}</td>
          </tr>
          {evalDoc.comment && (
            <tr>
              <td colSpan={4}><b>Yorum:</b> {evalDoc.comment}</td>
            </tr>
          )}
        </tbody>
      </table>
    </>
  );
}

export default function PerformansKarti() {
  const [sicil, setSicil] = useState("");
  const [card, setCard] = useState(null);
  const [year, setYear] = useState(new Date().getFullYear());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      const s = await api.get("/settings");
      setYear(s.data.active_year);
    })();
  }, []);

  const fetchCard = async () => {
    if (!sicil.trim()) return toast.error("Sicil No girin");
    setLoading(true);
    try {
      const list = await api.get("/personnel", { params: { q: sicil.trim() } });
      const match = list.data.find((p) => p.sicil_no === sicil.trim());
      if (!match) { toast.error("Personel bulunamadı"); setLoading(false); return; }
      const r = await api.get(`/personnel/${match.id}/card`, { params: { year } });
      setCard(r.data);
    } catch (e) { toast.error(formatApiError(e)); }
    setLoading(false);
  };

  const finalClass = card?.final_score == null ? "" : scoreClass(card.final_score);

  return (
    <div>
      <div className="no-print">
        <PageHeader title="Performans Kartı" subtitle="Sicil No ile personel bulun, kartı yazdırıp PDF olarak kaydedin">
          <Button onClick={() => window.print()} disabled={!card} className="bg-[#1E3A8A] hover:bg-[#1E40AF]" data-testid="print-btn">
            <Printer size={16} /> <span className="ml-1">Yazdır / PDF</span>
          </Button>
        </PageHeader>

        <Card className="p-4 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_140px_auto] gap-3 items-end">
            <div>
              <Label>Sicil No</Label>
              <div className="relative">
                <MagnifyingGlass size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input value={sicil} onChange={(e) => setSicil(e.target.value)} placeholder="Örn. 1001" className="pl-9"
                       onKeyDown={(e) => e.key === "Enter" && fetchCard()} data-testid="card-sicil" />
              </div>
            </div>
            <div>
              <Label>Yıl</Label>
              <Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} data-testid="card-year" />
            </div>
            <Button onClick={fetchCard} disabled={loading} className="bg-[#1E3A8A] hover:bg-[#1E40AF]" data-testid="card-fetch">
              {loading ? "…" : "Kart Getir"}
            </Button>
          </div>
        </Card>
      </div>

      {card && (
        <div className="print-card" data-testid="performans-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", borderBottom: "2px solid #111", paddingBottom: 8 }}>
            <div>
              <div style={{ fontSize: "9pt", textTransform: "uppercase", letterSpacing: "0.14em", color: "#334155" }}>
                Performans Değerlendirme Kartı
              </div>
              <h1>{card.personel.ad_soyad}</h1>
              <div style={{ fontSize: "10pt", color: "#334155" }}>
                Sicil No: <b>{card.personel.sicil_no}</b> · Müdürlük: <b>{card.personel.mudurluk}</b> · Yaka: <b>{card.personel.yaka}</b>
              </div>
            </div>
            <div style={{ textAlign: "right", fontSize: "10pt" }}>
              <div>Yıl: <b>{card.year}</b></div>
              <div>Ağırlık: Yön. {(card.settings.yonetici_weight * 100).toFixed(0)}% / İK {(card.settings.ik_weight * 100).toFixed(0)}%</div>
            </div>
          </div>

          <Table title="Yönetici Değerlendirmesi" evalDoc={card.yonetici_eval} />
          <Table title="İK Değerlendirmesi" evalDoc={card.ik_eval} />

          <h2>Nihai Skor</h2>
          {card.final_score == null ? (
            <div style={{ padding: "12px", border: "1px dashed #94a3b8", textAlign: "center", color: "#64748b" }}>
              Nihai skor, yönetici ve İK değerlendirmelerinin ikisi de tamamlandığında hesaplanır.
            </div>
          ) : (
            <div className={`final-score ${finalClass}`} data-testid="final-score">
              {Number(card.final_score).toFixed(2)} / 100
            </div>
          )}

          <h2>Tebliğ</h2>
          <div style={{ fontSize: "10pt", lineHeight: 1.6 }}>
            {card.year} yılına ait performans değerlendirme sonucum tarafıma tebliğ edilmiştir.
            Sonuca ilişkin görüşlerimi bildirme hakkımın olduğu bana bildirilmiştir.
          </div>
          <div className="sig-block">
            <div className="sig-box">Personel<br /><span style={{ color: "#64748b" }}>Ad-Soyad / İmza / Tarih</span></div>
            <div className="sig-box">Yönetici<br /><span style={{ color: "#64748b" }}>Ad-Soyad / İmza / Tarih</span></div>
            <div className="sig-box">İnsan Kaynakları<br /><span style={{ color: "#64748b" }}>Ad-Soyad / İmza / Tarih</span></div>
          </div>
        </div>
      )}
    </div>
  );
}
