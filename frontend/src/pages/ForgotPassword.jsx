import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import api, { formatApiError } from "@/lib/api";
import { toast } from "sonner";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPass, setNewPass] = useState("");
  const [step, setStep] = useState("request");
  const [loading, setLoading] = useState(false);

  const request = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post("/auth/forgot-password", { email });
      if (data.reset_token) {
        setToken(data.reset_token);
        toast.success("Sıfırlama token'ı oluşturuldu");
        setStep("reset");
      } else {
        toast.success("Kayıtlıysa e-postaya bilgi gönderildi");
      }
    } catch (e) {
      toast.error(formatApiError(e));
    }
    setLoading(false);
  };

  const reset = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { token, new_password: newPass });
      toast.success("Şifre güncellendi");
      setStep("done");
    } catch (e) {
      toast.error(formatApiError(e));
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen grid place-items-center bg-slate-50 px-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
        <h1 className="text-2xl font-bold text-slate-900">Şifre Sıfırlama</h1>
        <p className="text-sm text-slate-500 mt-1">
          E-postanızı girin, sıfırlama token'ı oluşturulacaktır (dev modu).
        </p>

        {step === "request" && (
          <form onSubmit={request} className="mt-6 space-y-4">
            <div>
              <Label htmlFor="fp-email">E-posta</Label>
              <Input id="fp-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                     data-testid="forgot-email" />
            </div>
            <Button type="submit" disabled={loading} className="w-full bg-[#1E3A8A] hover:bg-[#1E40AF]" data-testid="forgot-submit">
              {loading ? "…" : "Sıfırlama Token'ı Oluştur"}
            </Button>
          </form>
        )}

        {step === "reset" && (
          <form onSubmit={reset} className="mt-6 space-y-4">
            <div>
              <Label>Token</Label>
              <Input value={token} onChange={(e) => setToken(e.target.value)} required data-testid="reset-token" />
            </div>
            <div>
              <Label>Yeni Şifre</Label>
              <Input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} required data-testid="reset-newpass" />
            </div>
            <Button type="submit" disabled={loading} className="w-full bg-[#1E3A8A] hover:bg-[#1E40AF]" data-testid="reset-submit">
              {loading ? "…" : "Şifreyi Güncelle"}
            </Button>
          </form>
        )}

        {step === "done" && (
          <div className="mt-6 text-sm bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md p-3">
            Şifreniz güncellendi. <Link to="/login" className="underline font-semibold">Giriş yapın</Link>.
          </div>
        )}

        <div className="mt-6 text-sm">
          <Link to="/login" className="text-[#1E3A8A] hover:underline">← Girişe dön</Link>
        </div>
      </div>
    </div>
  );
}
