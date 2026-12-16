<div align="center">

# 🚀 VivaMate

**AI-Powered Mock Interview, Resume Clinic & Career Readiness Platform**

[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-7-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4.18-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Redis](https://img.shields.io/badge/Redis-Caching_%26_Queues-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://redis.io/)
[![Socket.io](https://img.shields.io/badge/Socket.io-Real--Time-010101?style=for-the-badge&logo=socket.io&logoColor=white)](https://socket.io/)
[![Sentry](https://img.shields.io/badge/Sentry-Observability-362D59?style=for-the-badge&logo=sentry&logoColor=white)](https://sentry.io/)

VivaMate is a production-oriented **MERN stack** platform built to help candidates master technical and behavioral interviews through **LLM-driven mock interviews**, **asynchronous AI resume analysis**, **real-time WebSocket updates**, **Redis-backed leaderboards & caching**, and **gamified daily practice**.

[API Documentation](./POSTMAN_COLLECTION.md) · [Screenshots](#-application-screenshots) · [Architecture](#-system-architecture) · [Key Features](#-key-features) · [Local Setup](#-getting-started)

</div>

---

## 🧠 Why This Project Stands Out

Beyond standard CRUD, VivaMate is engineered with production patterns used in scalable web applications:

- **Asynchronous Job Processing (`BullMQ` + `Redis`)**: Heavy AI resume scoring is offloaded to a background worker (`resumeWorker`), returning `202 Accepted` immediately and pushing results to the client over **Socket.io** upon completion.
- **Multi-Layer Redis Integration**: Powers dashboard response caching, **Sorted Set** global/weekly/monthly leaderboards, and distributed API/AI/Auth rate limiting (`rate-limit-redis`), with graceful fallback to MongoDB and in-memory stores when Redis is unavailable.
- **Structured LLM Evaluation**: Integrates **OpenRouter** (with **OpenAI** fallback support) to generate domain-specific questions, evaluate answers across Technical, Clarity, and Confidence dimensions, and compute session consistency scores.
- **Observability & Validation**: Instrumented with **Sentry** (`@sentry/node` + profiling), **Zod** request schema validation, **JWT** + `bcryptjs` authentication, and **Cloudinary** media storage.

---

## 📸 Application Screenshots

| Personalized Dashboard | Mock Interview Topic Selection |
| :---: | :---: |
| ![Dashboard](./docs/screenshots/dashboard.png) | ![Interview Selection](./docs/screenshots/interview-select.png) |
| **AI Resume Clinic (BullMQ + Socket.io)** | **Daily AI Challenge** |
| ![AI Resume Clinic](./docs/screenshots/resume-clinic.png) | ![Daily Challenge](./docs/screenshots/daily-challenge.png) |
| **Global & Weekly Leaderboard** | **Authentication & Onboarding** |
| ![Leaderboard](./docs/screenshots/leaderboard.png) | ![Login](./docs/screenshots/login.png) |

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    Client["React 19 + Vite Client\nRecharts · Framer Motion · Socket.io"]
    API["Express.js REST API\nJWT · Zod · Redis Rate Limiter"]
    Cache["Redis\nDashboard Cache · Leaderboards · Rate Limits"]
    Queue["BullMQ Queue & Worker\nAsync Resume Analysis"]
    DB["MongoDB / Mongoose\nUsers · Sessions · Challenges · Forum"]
    AI["OpenRouter / OpenAI\nQuestions · Evaluation · Resume Scoring"]
    Ext["External Services\nCloudinary · Resend / Nodemailer · Sentry"]

    Client <-->|HTTP REST| API
    Client <-->|Socket.io Real-Time| Queue
    API <--> Cache
    API <--> DB
    API -->|Enqueue Job 202| Queue
    API <--> AI
    Queue <--> AI
    Queue --> DB
    API --> Ext
    Queue --> Ext
```

---

## ✨ Key Features

### 1. 🤖 AI-Driven Mock Interviews (`/interview`, `/interview/select`, `/interview/config`)
- **Adaptive Question Generation**: Generates role- and tech-specific questions tailored to domain (e.g., Software Engineering, UI/UX) and stack, with **Junior**, **Intermediate**, and **Senior** difficulty scaling.
- **Resume-Aware Mode (`isResumeMode`)**: Conducts personalized mock interviews tailored to the candidate's uploaded resume.
- **Multi-Dimensional Scoring**: Evaluates every answer on **Technical Accuracy**, **Clarity**, and **Confidence**, alongside an overall **Consistency Score**, strengths, weaknesses, and actionable recommendations.
- **Exportable PDF Reports**: Generates downloadable A4 PDF interview summaries using `jsPDF` and `html2canvas`.

### 2. 📄 AI Resume Clinic (`/resume-clinic`)
- **Multi-Format Parsing**: Extracts text from **PDF** (`pdf-parse`) and **DOCX/DOC** (`mammoth`) files in memory, validating that uploads are actual resumes.
- **Non-Blocking Background Analysis**: Queues resume scoring jobs in **BullMQ** with exponential backoff retries (`3` attempts) and notifies the frontend in real time via **Socket.io** (`resume-analysis-completed:<userId>`).
- **Downloadable Audit**: Exports the full AI resume breakdown directly to PDF.

### 3. 📊 Analytics & Personalized Dashboard (`/dashboard`, `/analytics`)
- **Redis-Cached Metrics**: Serves `/api/dashboard` and `/api/dashboard/stats` with 10-minute Redis TTL caching.
- **Interactive Visualizations**: Built with **Recharts** to display skill breakdowns (**Technical**, **Communication**, **Problem Solving**, **Behavioral**) and 20-session **Performance Trends**.
- **Daily AI Insights**: Surfaces fresh AI-generated preparation tips via `/api/ai/insight`.

### 4. 🏆 Gamification, Challenges & Social (`/daily-challenge`, `/leaderboard`, `/achievements`)
- **Daily Challenges & Question Bank (`/questions`, `/bookmarks`)**: Daily coding/interview challenges, unified history (`/history`), subject-filtered question bank, and question bookmarking.
- **XP, Levels & Streaks**: Tracks user XP, levels, and daily streaks (`streakService`) across both challenges and mock interviews.
- **Achievement System**: Tiered badges (`common`, `rare`, `epic`, `legendary`) unlocked by XP milestones, streak length (up to 365 days), perfection, and speed.
- **Redis Leaderboards & Friends**: Global XP, Global Streak, Weekly, and Monthly leaderboards backed by Redis Sorted Sets, plus a Friends system (send/accept/decline requests and friend-only leaderboards).

### 5. 💬 Community, Notifications & UX Polish
- **Forum & Peer Messaging (`/forum`)**: Community discussions with comments, peer-to-peer messaging, and session feedback (`/feedback`).
- **Real-Time Notifications**: In-app notification bell for friend requests, achievements, streak warnings, and system alerts.
- **Power-User UX**: Lazy-loaded routes, **Command Palette**, **Keyboard Shortcuts**, **Onboarding Tour**, **Dark/Light Theme**, and **Framer Motion** page transitions.

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 7, React Router v7, Tailwind CSS, Framer Motion, Recharts, Lucide Icons, Radix UI Tooltip, `jsPDF`, `html2canvas`, `socket.io-client` |
| **Backend** | Node.js (18+), Express.js, Mongoose, Zod, JWT, `bcryptjs`, `helmet`, `morgan`, `cookie-parser` |
| **Data, Cache & Queues** | MongoDB, Redis (`ioredis`), BullMQ, `rate-limit-redis` |
| **AI & File Processing** | OpenRouter API, OpenAI API, `pdf-parse`, `mammoth`, `multer`, Cloudinary |
| **Real-Time, Email & Monitoring** | Socket.io, Resend, Nodemailer, Sentry (`@sentry/node`, `@sentry/profiling-node`) |
| **Testing & Tooling** | Jest, Supertest, ESLint, Postman |

---

## 📁 Project Structure

```text
vivamate/
├── InterviewIQ/
│   └── client/                     # React 19 + Vite frontend (Vercel-ready)
│       ├── src/
│       │   ├── components/         # CommandPalette, OnboardingTour, KeyboardShortcuts, NotificationBell, etc.
│       │   ├── context/            # AuthContext, ThemeContext
│       │   ├── hooks/              # useNotifications
│       │   ├── pages/              # Dashboard, Interview, InterviewSummary, ResumeAnalyzer, Analytics,
│       │   │                       # DailyChallenge, Leaderboard, Achievements, QuestionBank, Forum, Profile
│       │   └── services/           # Axios API client, authService, interviewService, Socket.io client
│       ├── vercel.json             # SPA rewrite rules for Vercel deployment
│       └── package.json
├── server/                         # Node.js + Express backend
│   ├── src/
│   │   ├── config/                 # MongoDB, Redis, BullMQ, Cloudinary, Sentry setup
│   │   ├── controllers/            # AI, Auth, Challenge, InterviewSession, Preferences, Response, Resume
│   │   ├── middleware/             # JWT protect, Redis rate limiters, Multer upload, Zod validate
│   │   ├── models/                 # User, InterviewSession, DailyChallenge, ChallengeCompletion, DailyInsight, Response
│   │   ├── queues/                 # BullMQ resumeQueue
│   │   ├── routes/                 # Modular REST API routes
│   │   ├── schemas/                # Zod validation schemas
│   │   ├── services/               # achievementService, leaderboardService, streakService
│   │   ├── utils/                  # aiPrompt builders, mailer (Resend/Nodemailer), notificationHelper
│   │   └── workers/                # BullMQ resumeWorker (emits Socket.io events)
│   ├── routes/                     # Forum, Feedback, Message, Dashboard routes
│   ├── models/                     # Forum, Feedback, Message models
│   ├── server.js                   # HTTP + Socket.io server entrypoint
│   └── package.json
├── POSTMAN_COLLECTION.md           # Full API endpoint & test script reference
└── README.md
```

---

## 📘 API Overview

Full request/response payloads and Postman test scripts are documented in [POSTMAN_COLLECTION.md](./POSTMAN_COLLECTION.md).

| Module | Base Path | Highlights |
| :--- | :--- | :--- |
| **Auth & Profile** | `/api/auth` | Register, login, logout, OTP password reset, profile updates, `/me` |
| **AI Engine** | `/api/ai` | Question generation, answer evaluation, daily insights, health check |
| **Interviews** | `/api/interview`, `/api/responses` | Start session, save per-question responses, generate & fetch summaries |
| **Uploads & Resume** | `/api/upload` | Cloudinary image/video uploads, sync resume parsing, async BullMQ resume analysis |
| **Dashboard** | `/api/dashboard` | Redis-cached user stats, skill breakdown, 20-session trend |
| **Challenges** | `/api/challenge` | Daily challenge, submissions, unified history, bookmarks |
| **Leaderboards** | `/api/leaderboard` | Global/weekly ranks, user rank context, achievements, friends management |
| **Community** | `/api/forum`, `/api/messages`, `/api/feedback` | Forum posts & comments, direct messages, interview feedback |
| **Preferences & Alerts** | `/api/preferences`, `/api/notifications` | Dashboard layout, onboarding status, theme/email settings, notifications |

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** `>= 18.0.0`
- **MongoDB** (local instance or MongoDB Atlas)
- **Redis** (recommended for caching, leaderboards, rate limiting, and BullMQ resume analysis)
- **OpenRouter** (or OpenAI) API key

### 1. Clone the Repository
```bash
git clone https://github.com/<your-username>/vivamate.git
cd vivamate
```

### 2. Backend Setup (`server/`)
```bash
cd server
npm install
```

Create `server/.env` with your configuration:
```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret

# AI Provider
OPENROUTER_API_KEY=your_openrouter_api_key
OPENROUTER_MODEL=openai/gpt-4o-mini

# Redis (Caching, Leaderboards, Rate Limiting & BullMQ)
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_TLS=false

# Email (OTP & Notifications)
RESEND_API_KEY=your_resend_api_key
EMAIL_FROM=noreply@yourdomain.com
EMAIL_USER=your_smtp_email
EMAIL_PASS=your_smtp_password

# Media & Observability
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_key
CLOUDINARY_API_SECRET=your_cloudinary_secret
SENTRY_DSN=your_sentry_dsn
```

Start the backend server (also starts the Socket.io server and BullMQ `resumeWorker`):
```bash
npm start
```

### 3. Frontend Setup (`InterviewIQ/client/`)
```bash
cd ../InterviewIQ/client
npm install
```

Optionally configure `InterviewIQ/client/.env` if your backend is not on `http://localhost:5000`:
```env
VITE_API_URL=http://localhost:5000/api
```

Start the Vite development server:
```bash
npm run dev
```

The app will be available at `http://localhost:5173`.
