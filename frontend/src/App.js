import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { Toaster } from "@/components/ui/sonner";
import ProtectedRoute from "@/components/app/ProtectedRoute";
import AppShell from "@/components/app/AppShell";

import Login from "@/pages/Login";
import ForgotPassword from "@/pages/ForgotPassword";
import Dashboard from "@/pages/Dashboard";
import Personel from "@/pages/Personel";
import Kriterler from "@/pages/Kriterler";
import Degerlendirme from "@/pages/Degerlendirme";
import PerformansKarti from "@/pages/PerformansKarti";
import YillikKarsilastirma from "@/pages/YillikKarsilastirma";
import Ayarlar from "@/pages/Ayarlar";
import Kullanicilar from "@/pages/Kullanicilar";

function RoleHome() {
  const { user } = useAuth();
  if (user?.role === "IK") return <Dashboard />;
  return <Navigate to="/personel" replace />;
}

function Shell({ children }) {
  return <AppShell>{children}</AppShell>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Toaster position="top-right" richColors />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/sifre-sifirla" element={<ForgotPassword />} />

          <Route path="/" element={<ProtectedRoute><Shell><RoleHome /></Shell></ProtectedRoute>} />
          <Route path="/personel" element={<ProtectedRoute><Shell><Personel /></Shell></ProtectedRoute>} />
          <Route path="/kriterler" element={<ProtectedRoute roles={["IK"]}><Shell><Kriterler /></Shell></ProtectedRoute>} />
          <Route path="/degerlendirme" element={<ProtectedRoute><Shell><Degerlendirme /></Shell></ProtectedRoute>} />
          <Route path="/kart" element={<ProtectedRoute><Shell><PerformansKarti /></Shell></ProtectedRoute>} />
          <Route path="/karsilastirma" element={<ProtectedRoute><Shell><YillikKarsilastirma /></Shell></ProtectedRoute>} />
          <Route path="/ayarlar" element={<ProtectedRoute roles={["IK"]}><Shell><Ayarlar /></Shell></ProtectedRoute>} />
          <Route path="/kullanicilar" element={<ProtectedRoute roles={["IK"]}><Shell><Kullanicilar /></Shell></ProtectedRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
