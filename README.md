# Tripzee AI Marketing Command Center

Autonomous AI-powered marketing automation platform for **Tripzee** (Dhaka, Bangladesh).

## Quick Start (Local)
1. Copy `.env.example` to `.env` and fill in `GEMINI_API_KEY` (optional, works in mock mode without it).
2. Start PostgreSQL & n8n: `docker compose up -d`
3. Push database schema & seed: `npm --prefix apps/backend run db:push && npm run db:seed`
4. Start backend: `npm run dev:backend` (runs on `http://localhost:4000`)
5. Start frontend: `npm run dev:frontend` (runs on `http://localhost:5173`)
6. Login with `admin@tripzee.com.bd` / `TripzeeAdmin2026!`

## Safety & Protection
- The existing Tripzee live website (`d:\Tripzee-main for Marketing Automation`) is strictly **READ-ONLY**.
- No AI-generated content is ever published without explicit human approval in the **Approval Center**.
