<p align="center">
  <img src="./assets/club-logo.png" alt="MCBÜ Proje ve İnovasyon Kulübü Logo" width="120" />
</p>

<h1 align="center">MCBÜ Proje ve İnovasyon Kulübü — Mobil Yönetim Uygulaması</h1>

<p align="center">
  <strong>Vorion Team</strong> &amp; <strong>A2 Stardust Roket Takımı</strong> için Android &amp; iOS uyumlu,<br />
  Neon PostgreSQL + Prisma + Next.js REST API + React Native (Expo) tabanlı kulüp ve robotik takımı yönetim platformu.
</p>

<p align="center">
  <a href="https://fgud2383.github.io/mcbu-pik-app/"><strong>📱 Canlı Mobil Uygulama (Tek Tık Kurulum · PWA)</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/fgud2383/mcbu-pik-app/releases/latest"><strong>🤖 Android APK İndir (Son Sürüm)</strong></a>
</p>

---

## ✨ Temel Mimari & Güvenlik

- **Mobil Uygulama:** React Native (Expo + TypeScript) — Android &amp; iOS tek kod tabanı + **Karanlık / Aydınlık / Sistem Teması** (`mobile/src/theme/theme.tsx`) + **Çevrimdışı Önbellek (Offline-First)**.
- **Güvenli Backend API:** Mobil uygulama veritabanına doğrudan bağlanmaz; **Vercel / Render** üzerinde barındırılabilir **Next.js App Router REST API** ve **JWT Access + Refresh Token Rotation** ile korunur.
- **Veritabanı:** **Neon Serverless PostgreSQL** + **Prisma ORM** (`backend/prisma/schema.prisma` &amp; `seed.ts`).
- **Discord Tarzı 5 Kademeli Hiyerarşi:** `Uygulama Kurucusu` (değiştirilemez) → `Başkan` → `Başkan Yardımcısı` → `Yönetim Ekibi` → `Takım Üyesi` + özel izinler ve renkli rozetler.
- **Kesin Takım İzolasyonu (Multi-Tenant):** **Vorion Team** ve **A2 Stardust Roket Takımı** verileri API middleware seviyesinde `teamId` ile tamamen izoledir; üst yönetim (Kurucu, Başkan, Başkan Yrd.) takım seçici (Switcher) ile tüm takımlara erişebilir.
- **Otomatik E-posta Botu (Resend):** Kulüp renkleriyle HTML tasarımlı *Hoş Geldiniz*, *Hesap Onayı &amp; Takım Atama* ve *6 Haneli Şifre Sıfırlama* mailleri.

---

## 🧩 13 Entegre Modül

| # | Modül | Açıklama |
| :-: | :--- | :--- |
| 1 | **Genel Bakış (Dashboard)** | Rol ve takıma özel özet kartlar, kritik stok uyarıları, yarışma geri sayımları ve duyurular |
| 2 | **Dijital Kulüp Kimlik Kartı** | Kulüp logosu, renkli rol rozeti, takım adı ve çevrimdışı doğrulanabilir kişisel QR kod |
| 3 | **Akıllı Envanter &amp; QR Zimmet** | Takıma özel stok takibi, parça bazlı QR kod ve kamerayla **Zimmet Al / İade Et** |
| 4 | **Ortak Atölye Rezervasyonu** | 3D yazıcılar, lehim ve test ekipmanları için **çakışma korumalı** ortak randevu takvimi |
| 5 | **Etkinlik &amp; Teknik Gezi (RSVP)** | Tek tıkla katılım yanıtı, kontenjan takibi ve yöneticiler için **Excel (`.xlsx`) &amp; PDF** dışa aktarma |
| 6 | **Sponsorluk CRM (Kanban)** | Aday → Mail → Toplantı → Onay aşamaları ve 5 gün dönüş alınmazsa otomatik **Takip Et** uyarısı |
| 7 | **Görev &amp; Yarışma Takvimi** | Alt ekip filtreli (*Mekanik, Elektronik, Yazılım, Medya*) görev atama, anlık Push ve ÖTR/KTR/DTR geri sayımı |
| 8 | **Bütçe &amp; Harcama Takibi** | Takıma özel gelir-gider, fiş/fatura kaydı ve kişisel harcamalar için geri ödeme takibi |
| 9 | **Teknik Doküman Merkezi** | Yalnızca yetkililere açık (normal üyelere API seviyesinde gizli) şartname, KTR/DTR ve CAD/GitHub arşivi |
| 10 | **Hızlı Oylama &amp; Anket** | Takım veya kulüp geneli tek tıkla oylama ve canlı sonuç yüzdeleri |
| 11 | **QR Toplantı Yoklaması** | 5 dakikalık geçici QR kod ile yoklama alma ve otomatik aktiflik puanı |
| 12 | **İşlem Geçmişi (Audit Log)** | Yalnızca `Uygulama Kurucusu` ve `Başkan` erişimine açık zaman damgalı denetim günlüğü |
| 13 | **Kişisel Gizli Notlar &amp; Alarm** | `userId` bazlı %100 özel (Kurucu dâhil kimsenin erişemediği) not defteri ve cihaz içi yerel alarm |

---

## 📱 Telefona Kurulum

### 1. Tek Tıkla PWA Kurulumu (Android &amp; iOS)
[https://fgud2383.github.io/mcbu-pik-app/](https://fgud2383.github.io/mcbu-pik-app/) adresini telefonunuzda açıp **Kur / Ana Ekrana Ekle** seçeneğine dokunmanız yeterlidir.

### 2. Android `.apk` Kurulumu
[GitHub Releases](https://github.com/fgud2383/mcbu-pik-app/releases/latest) sayfasından `mcbu-pik-app.apk` dosyasını indirip doğrudan Android cihazınıza kurabilirsiniz.

---

## ⚙️ Geliştirici Kurulumu

### Backend (Neon PostgreSQL + Next.js API)
```bash
cd backend
npm install
# backend/.env içine DATABASE_URL, DIRECT_URL ve RESEND_API_KEY ekleyin
npx prisma db push
npx prisma db seed
npm run dev
```

### Mobil Uygulama (Expo / EAS)
```bash
cd mobile
npm install --legacy-peer-deps
npx expo start
```

---

## Lisans

MIT Lisansı — **MCBÜ Proje ve İnovasyon Kulübü** · Geliştirici: [@fgud2383](https://github.com/fgud2383)
