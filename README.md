# 🤖 Assistant AI

<div align="center">

[![Next.js](https://img.shields.io/badge/Next.js-16.1.1-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-blue?logo=react)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8?logo=tailwindcss)](https://tailwindcss.com/)
[![NextAuth](https://img.shields.io/badge/NextAuth-4.24-purple)](https://next-auth.js.org/)

**A smart AI assistant with RAG (Retrieval Augmented Generation) capabilities**

[🇮🇩 Bahasa Indonesia](./README.id.md)

</div>

---

## ✨ Features

- 🧠 **RAG Chatbot** - Intelligent responses based on your uploaded data
- 🔐 **Authentication** - Username-based login with NextAuth v4
- 👥 **Role Management** - Superadmin, Admin, User roles with permissions
- 📊 **Data Upload** - Support for CSV, XLSX, and XLS files
- 🎨 **Multi-theme** - Beautiful color themes
- ⚡ **Response Time** - Display response time for each message
- 🔒 **Local Data** - Your data stays on your machine

---

## 🛠️ Tech Stack

| Category | Technology |
|----------|-----------|
| **Framework** | Next.js 16.1.1 (App Router) |
| **Frontend** | React 19, Tailwind CSS 4, Radix UI |
| **Auth** | NextAuth v4 (Credentials Provider) |
| **Database** | SQLite (better-sqlite3) + Drizzle ORM |
| **Vector Store** | LanceDB |
| **LLM** | OpenRouter API |
| **File Parser** | xlsx, papaparse |

---

## 📋 Prerequisites

- **Node.js** v18 or higher
- **OpenRouter API Key** - Get from [openrouter.ai](https://openrouter.ai/)

---

## 🚀 Installation

1. **Clone & Install**
   ```bash
   git clone <repository-url>
   cd assistant-ai-talk-excel
   npm install
   ```

2. **Configure Environment**
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env` with your settings:
   ```env
   DATABASE_URL=./data/local.db
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   PORT=3000
   PM2_APP_NAME=assistant-ai
   OPENROUTER_API_KEY=<your-api-key>
   NEXTAUTH_SECRET=<generate-with-openssl-rand-base64-32>
   NEXTAUTH_URL=http://localhost:3000
   ```

3. **Initialize Database**
   ```bash
   npm run push
   ```

4. **Create Default Users**
   ```bash
   npm run seed
   ```
   This will create 3 users (superadmin, admin, user) with generated passwords.

5. **Build & Start**
   ```bash
   npm run build
   npm run start
   ```

---

## 🔐 Authentication

The application uses **username-only authentication** (no email required).

### Default Users
Run `npm run seed` to create default users with auto-generated passwords.

### Add User Manually
```bash
npx tsx scripts/add-user.ts <username> <password> <role>
# Example: npx tsx scripts/add-user.ts john password123 admin
```

**Available Roles:** `superadmin`, `admin`, `user`

---

## 📦 NPM Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Build for production |
| `npm run start` | Start production server |
| `npm run seed` | Create default users |
| `npm run push` | Push database schema |
| `npm run lint` | Run ESLint |

---

## 🚀 PM2 Deployment

```bash
# Start with PM2
pm2 start ecosystem.config.js

# View logs
pm2 logs

# Restart
pm2 restart all
```

Configure `PM2_APP_NAME` and `PORT` in your `.env` file.

---

## 📁 Project Structure

```
├── actions/          # Server Actions
├── app/              # Next.js App Router
│   ├── api/auth/     # NextAuth API routes
│   ├── login/        # Login page
│   └── page.tsx      # Main page
├── components/       # React Components
├── lib/              # Utilities
│   ├── db/           # Drizzle ORM
│   └── session.ts    # Session helpers
├── scripts/          # CLI scripts
│   ├── seed-users.ts # Create default users
│   └── add-user.ts   # Add single user
└── types/            # TypeScript definitions
```

---

## 📄 License

MIT License

---

<div align="center">
Made with ❤️ using Next.js and NextAuth
</div>
