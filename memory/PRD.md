# Performans Değerlendirme Sistemi — PRD

## Problem Statement (özet)
2800 çalışan için müdürlük ve yaka bazlı dinamik kriterlerle yönetici + İK değerlendirmesi
yapıp nihai skor üreten ve yazdırılabilir A4 performans kartı çıkaran web uygulaması.

## User Personas
- **İK (Admin):** Personel, kriter, ağırlık, aktif yıl ve kullanıcı yönetimi + dashboard.
- **Yönetici:** Kendi ekibindeki personele Yönetici kriterlerinden puan verir.

## Core Requirements (static)
1. E-posta + şifre JWT auth (httpOnly cookies + Bearer fallback), rol bazlı erişim.
2. Personel yönetimi (CRUD + Excel/CSV bulk upsert, arama/filtre).
3. Ayarlar: müdürlük, yaka, ağırlıklar (yönetici/İK), aktif yıl, düşük performans eşiği.
4. Yaka bazlı kriter setleri (yönetici + İK), ağırlık toplam bilgilendirmesi.
5. Değerlendirme ekranı: canlı ağırlıklı skor, yorum, kaydet/güncelle.
6. Performans Kartı (A4 print CSS): Yönetici + İK tabloları, nihai skor bloğu, tebliğ + ıslak imza alanları.
7. Yıllık karşılaştırma (Recharts bar chart).
8. İK Dashboard: KPI kartları, müdürlük bar chart, yaka pie chart, düşük performans tablosu, tamamlanma oranları.
9. Kullanıcı yönetimi (İK).
10. Excel dışa aktarım (SheetJS/xlsx frontend'de).

## Architecture
- **Backend:** FastAPI + Motor (MongoDB), bcrypt + PyJWT. Tek dosya `/app/backend/server.py`.
- **Frontend:** React (CRA + craco), Tailwind + shadcn/ui, Recharts, sonner (toasts), @phosphor-icons/react, @fontsource/manrope + ibm-plex-sans, SheetJS.
- **Auth:** httpOnly cookies (SameSite=None, Secure) + login response'ta Bearer token fallback. Seed'de idempotent admin oluşturma.
- **DB Koleksiyonları:** users, personnel, departments, collars, criteria, evaluations, settings, password_reset_tokens.

## Implemented (2026-02-22)
- Auth: login/logout/me/forgot/reset — Turkish error messages, cookie + Bearer.
- Seed: 1 İK (okanozdemir@nilufer.bel.tr / 123456), 1 örnek yönetici, 5 yaka, 2 müdürlük, 8 personel, 5 yaka × 2 tip kriter seti.
- Sayfalar: Login, Şifre Sıfırla, Dashboard, Personel, Kriterler, Değerlendirme, Performans Kartı, Yıllık Karşılaştırma, Kullanıcılar, Ayarlar.
- Print CSS: A4 layout, sadece kart görünür, tebliğ + ıslak imza blokları.
- Excel: SheetJS ile bulk import (dosya yükle veya yapıştır) ve export.
- Backend testleri: 36/36 pass (auth, personel, kriter, değerlendirme, kart, dashboard, kullanıcılar).

## What Users Get
- Yönetici kendi ekibini görür ve puanlar; İK aynı personele farklı kriter setinden puan verir.
- Kart ekranında sicil ile bulup tarayıcıdan Yazdır → PDF olarak alınır (A4 kart).
- Dashboard'da müdürlük ortalamaları, yaka dağılımı, düşük performans listesi.

## Backlog / P1
- E-posta ile şifre sıfırlama linki (Resend).
- CORS domain kısıtlaması + brute-force lockout.
- server.py'ı routerlar halinde bölmek (auth/personnel/eval/dashboard).
- Rol filtreli export (yönetici kendi ekibi kartlarını toplu PDF olarak alsın).
- Değerlendirme geçmişi (audit log) — kim, ne zaman değiştirdi.

## Backlog / P2
- Personel self-servis giriş + dijital tebliğ onayı.
- SSO / LDAP.
- Sunucu tarafı PDF üretimi + e-posta gönderimi.
- Çoklu dönem (yıl içi ara değerlendirme).
- İtiraz / revizyon iş akışı.
