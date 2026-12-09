# Tripzee AI Marketing Command Center — Free Cloud Deployment Guide

## 1. Database: Supabase (Free PostgreSQL)
1. Create a free project at https://supabase.com
2. Go to **Project Settings → Database → Connection String (URI)** and copy the PostgreSQL URI.
3. Run locally once to push tables & seed admin:
   - Set `DATABASE_URL` in `.env` to your Supabase URI
   - Run: `npx --prefix apps/backend prisma db push --schema=apps/backend/prisma/schema.prisma`
   - Run: `node apps/backend/prisma/seed.js`

## 2. Backend: Render (Free Tier)
1. Push `d:\tripzee-marketing` to a **Private** GitHub repository.
2. Go to https://render.com → **New → Blueprint** and connect your GitHub repo (`render.yaml` is auto-detected).
3. Fill in the environment variables (`DATABASE_URL`, `FRONTEND_URL`, `PORTAL_BASE_URL`, `GEMINI_API_KEY`, `META_PAGE_ID`, `META_PAGE_ACCESS_TOKEN`).

## 3. Frontend: Vercel or Cloudflare Pages (Free)
1. Import the same GitHub repo in https://vercel.com (`vercel.json` is auto-detected).
2. Add Environment Variable: `VITE_API_URL=https://your-render-backend.onrender.com`
3. Deploy! Now you can access your dashboard from any phone or laptop anywhere.
