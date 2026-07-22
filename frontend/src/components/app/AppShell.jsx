import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import {
  ChartBar, Users, ListChecks, ClipboardText, IdentificationCard,
  ChartLineUp, GearSix, UsersThree, SignOut,
} from "@phosphor-icons/react";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: ChartBar, roles: ["IK"] },
  { to: "/personel", label: "Personel", icon: Users, roles: ["IK", "YONETICI"] },
  { to: "/kriterler", label: "Kriterler", icon: ListChecks, roles: ["IK"] },
  { to: "/degerlendirme", label: "Değerlendirme", icon: ClipboardText, roles: ["IK", "YONETICI"] },
  { to: "/kart", label: "Performans Kartı", icon: IdentificationCard, roles: ["IK", "YONETICI"] },
  { to: "/karsilastirma", label: "Yıllık Karşılaştırma", icon: ChartLineUp, roles: ["IK", "YONETICI"] },
  { to: "/kullanicilar", label: "Kullanıcılar", icon: UsersThree, roles: ["IK"] },
  { to: "/ayarlar", label: "Ayarlar", icon: GearSix, roles: ["IK"] },
];

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const items = NAV_ITEMS.filter((n) => n.roles.includes(user?.role));

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <aside className="no-print w-64 shrink-0 bg-slate-900 text-white flex flex-col">
        <div className="px-5 py-6 border-b border-white/10">
          <div className="text-[11px] uppercase tracking-[0.2em] text-slate-400">Performans</div>
          <div className="font-[Manrope] text-lg font-bold leading-tight mt-1">Değerlendirme<br/>Sistemi</div>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {items.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.to === "/"}
              className={({ isActive }) => `side-link ${isActive ? "active" : ""}`}
              data-testid={`nav-${it.to.replace("/", "") || "dashboard"}`}
            >
              <it.icon size={18} weight="bold" />
              <span>{it.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="px-4 py-4 border-t border-white/10 text-sm">
          <div className="text-white font-semibold truncate" data-testid="header-user-name">{user?.name}</div>
          <div className="text-slate-400 text-xs truncate">{user?.email}</div>
          <div className="mt-2">
            <span className="inline-block px-2 py-0.5 rounded bg-blue-800/40 text-blue-100 text-[11px] font-semibold tracking-wide">
              {user?.role === "IK" ? "İNSAN KAYNAKLARI" : "YÖNETİCİ"}
            </span>
          </div>
          <button
            onClick={async () => { await logout(); navigate("/login"); }}
            data-testid="logout-btn"
            className="mt-3 w-full inline-flex items-center gap-2 justify-center px-3 py-2 rounded-md bg-white/5 hover:bg-white/10 text-slate-100 text-sm transition-colors"
          >
            <SignOut size={16} /> Çıkış Yap
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-auto">
        <div className="max-w-[1400px] mx-auto px-8 py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
