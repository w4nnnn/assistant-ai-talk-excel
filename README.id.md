# 🤖 Assistant AI

<div align="center">

[![Next.js](https://img.shields.io/badge/Next.js-16.1.1-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-blue?logo=react)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8?logo=tailwindcss)](https://tailwindcss.com/)
[![NextAuth](https://img.shields.io/badge/NextAuth-4.24-purple)](https://next-auth.js.org/)

**Asisten AI cerdas dengan kemampuan RAG (Retrieval Augmented Generation)**

[🇺🇸 English](./README.md)

</div>

---

## ✨ Fitur

- 🧠 **RAG Chatbot** - Jawaban cerdas berdasarkan data yang diupload
- 🔐 **Autentikasi** - Login berbasis username dengan NextAuth v4
- � **Manajemen Role** - Role Superadmin, Admin, User dengan permission
- 📊 **Upload Data** - Mendukung file CSV, XLSX, dan XLS
- 🎨 **Multi-tema** - Tema warna yang menarik
- ⚡ **Waktu Respons** - Menampilkan waktu respons untuk setiap pesan
- 🔒 **Data Lokal** - Data Anda tetap di mesin Anda

---

## 🛠️ Teknologi

| Kategori | Teknologi |
|----------|-----------|
| **Framework** | Next.js 16.1.1 (App Router) |
| **Frontend** | React 19, Tailwind CSS 4, Radix UI |
| **Auth** | NextAuth v4 (Credentials Provider) |
| **Database** | SQLite (better-sqlite3) + Drizzle ORM |
| **Vector Store** | LanceDB |
| **LLM** | OpenRouter API |
| **Parser File** | xlsx, papaparse |

---

## 📋 Prasyarat

- **Node.js** v18 atau lebih tinggi
- **OpenRouter API Key** - Dapatkan dari [openrouter.ai](https://openrouter.ai/)

---

## 🚀 Instalasi

1. **Clone & Install**
   ```bash
   git clone <repository-url>
   cd assistant-ai-talk-excel
   npm install
   ```

2. **Konfigurasi Environment**
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env` dengan pengaturan Anda:
   ```env
   DATABASE_URL=./data/local.db
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   PORT=3000
   PM2_APP_NAME=assistant-ai
   OPENROUTER_API_KEY=<api-key-anda>
   NEXTAUTH_SECRET=<generate-dengan-openssl-rand-base64-32>
   NEXTAUTH_URL=http://localhost:3000
   ```

3. **Inisialisasi Database**
   ```bash
   npm run push
   ```

4. **Buat User Default**
   ```bash
   npm run seed
   ```
   Ini akan membuat 3 user (superadmin, admin, user) dengan password yang di-generate.

5. **Build & Start**
   ```bash
   npm run build
   npm run start
   ```

---

## 🔐 Autentikasi

Aplikasi menggunakan **autentikasi berbasis username** (tidak memerlukan email).

### User Default
Jalankan `npm run seed` untuk membuat user default dengan password otomatis.

### Tambah User Manual
```bash
npx tsx scripts/add-user.ts <username> <password> <role>
# Contoh: npx tsx scripts/add-user.ts john password123 admin
```

**Role yang tersedia:** `superadmin`, `admin`, `user`

---

## � NPM Scripts

| Perintah | Deskripsi |
|----------|-----------|
| `npm run dev` | Jalankan development server |
| `npm run build` | Build untuk production |
| `npm run start` | Jalankan production server |
| `npm run seed` | Buat user default |
| `npm run push` | Push schema database |
| `npm run lint` | Jalankan ESLint |

---

## 🚀 Deploy dengan PM2

```bash
# Start dengan PM2
pm2 start ecosystem.config.js

# Lihat logs
pm2 logs

# Restart
pm2 restart all
```

Konfigurasi `PM2_APP_NAME` dan `PORT` di file `.env` Anda.

---

## � Struktur Project

```
├── actions/          # Server Actions
├── app/              # Next.js App Router
│   ├── api/auth/     # NextAuth API routes
│   ├── login/        # Halaman login
│   └── page.tsx      # Halaman utama
├── components/       # Komponen React
├── lib/              # Utilitas
│   ├── db/           # Drizzle ORM
│   └── session.ts    # Helper session
├── scripts/          # Script CLI
│   ├── seed-users.ts # Buat user default
│   └── add-user.ts   # Tambah user satuan
└── types/            # Definisi TypeScript
```

---

## 📄 Lisensi

MIT License

---

<div align="center">
Dibuat dengan ❤️ menggunakan Next.js dan NextAuth
</div>
