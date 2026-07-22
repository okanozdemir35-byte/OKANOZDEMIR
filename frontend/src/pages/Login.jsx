import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { Navigate, Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { Buildings, LockKey } from "@phosphor-icons/react";

export default function Login() {
  const { user, login } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  if (user && user !== false) {
    const to = location.state?.from || "/";
    return <Navigate to={to} replace />;
  }

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setLoading(true);
    const ok = await login(email.trim(), password);
    setLoading(false);
    if (!ok) {
      setErr("E-posta veya şifre hatalı");
      toast.error("Giriş başarısız");
    } else {
      toast.success("Hoş geldiniz");
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white">
      {/* Left: form */}
      <div className="flex flex-col justify-center px-8 sm:px-14 lg:px-20 py-12">
        <div className="max-w-md w-full">
          <div className="flex items-center gap-2 mb-10">
            <div className="w-9 h-9 rounded-md bg-[#1E3A8A] text-white grid place-items-center">
              <Buildings size={20} weight="bold" />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-[0.22em] text-slate-500 font-semibold">Kurumsal</div>
              <div className="font-[Manrope] font-bold text-slate-900 leading-none mt-0.5">Performans Sistemi</div>
            </div>
          </div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Giriş Yap</h1>
          <p className="text-slate-500 mt-2 text-sm">
            Yönetici ve İK için değerlendirme, kart ve dashboard tek noktada.
          </p>

          <form onSubmit={submit} className="mt-8 space-y-4" data-testid="login-form">
            <div>
              <Label htmlFor="email" className="text-slate-700">E-posta</Label>
              <Input
                id="email" type="email" autoComplete="username" required
                value={email} onChange={(e) => setEmail(e.target.value)}
                placeholder="ornek@kurum.com"
                className="mt-1.5"
                data-testid="login-email"
              />
            </div>
            <div>
              <Label htmlFor="password" className="text-slate-700">Şifre</Label>
              <Input
                id="password" type="password" autoComplete="current-password" required
                value={password} onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5"
                data-testid="login-password"
              />
            </div>
            {err && (
              <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                {err}
              </div>
            )}
            <Button
              type="submit" disabled={loading}
              className="w-full bg-[#1E3A8A] hover:bg-[#1E40AF] text-white h-11 rounded-md transition-colors"
              data-testid="login-submit"
            >
              {loading ? "Giriş yapılıyor…" : "Giriş Yap"}
            </Button>
            <div className="text-right">
              <Link to="/sifre-sifirla" className="text-sm text-[#1E3A8A] hover:underline" data-testid="forgot-link">
                Şifremi Unuttum
              </Link>
            </div>
          </form>
        </div>
      </div>

      {/* Right: image */}
      <div
        className="hidden lg:block relative"
        style={{
          backgroundImage:
            "linear-gradient(180deg, rgba(15,23,42,0.55), rgba(30,58,138,0.85)), url('https://images.pexels.com/photos/29819299/pexels-photo-29819299.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=1200&w=1600')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="absolute inset-0 flex flex-col justify-end p-14 text-white">
          <LockKey size={28} weight="duotone" />
          <h2 className="text-3xl font-bold font-[Manrope] mt-3 max-w-md leading-tight">
            2800 çalışan için tek merkezden performans yönetimi
          </h2>
          <p className="text-white/80 mt-3 max-w-md text-sm leading-relaxed">
            Yaka bazlı dinamik kriterler, yönetici + İK değerlendirmesi, yazdırılabilir A4 performans kartı ve İK dashboard'u.
          </p>
        </div>
      </div>
    </div>
  );
}
