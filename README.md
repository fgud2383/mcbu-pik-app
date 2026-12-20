# MCBÜ Proje ve İnovasyon Kulübü — Mobil Yönetim Uygulaması

**Vorion Team** ve **A2 Stardust Roket Takımı** için geliştirilmiş, **Android & iOS** uyumlu, **Neon PostgreSQL + Prisma + Next.js REST API + React Native (Expo)** tabanlı kulüp ve robotik takımı yönetim sistemi.

---

## Proje Yapısı

- `backend/` — Next.js App Router REST API, Prisma ORM (Neon PostgreSQL), JWT Access/Refresh Auth, Discord tarzı 5 kademeli rol/izin hiyerarşisi, kesin `teamId` izolasyonu, Resend HTML E-posta Botu, Excel (`.xlsx`) & PDF dışa aktarma.
- `mobile/` — React Native (Expo + TypeScript) mobil uygulaması, Karanlık/Aydınlık/Sistem teması (`src/theme/theme.ts`), çevrimdışı önbellek & senkronizasyon kuyruğu, Dijital Kimlik Kartı, Expo Camera QR Okuyucu, yerel not alarmları ve `eas.json` APK/QR dağıtımı.

---

## 1. Backend & Neon PostgreSQL Kurulumu

```bash
cd backend
npm install
# backend/.env içine kendi Neon DATABASE_URL / DIRECT_URL ve RESEND_API_KEY bilgilerinizi girin
npx prisma db push
npx prisma db seed
npm run dev
```

> **Ücretsiz Yayına Alma (Vercel):** `backend` klasörünü Vercel'e bağlayıp `.env` değişkenlerini tanımlamanız yeterlidir.

---

## 2. Mobil Uygulama (Expo Go / QR ile `.apk` Dağıtımı)

```bash
cd mobile
npm install
npx expo start
```

### Android `.apk` Oluşturma ve QR ile Paylaşma (EAS Build)
```bash
npm install -g eas-cli
eas login
cd mobile
eas build -p android --profile preview
```
Build tamamlandığında Expo size doğrudan indirilebilir **QR kod ve `.apk` linki** verecektir; kulüp üyeleri bu QR kodu okutarak uygulamayı Android cihazlarına kurabilir.
