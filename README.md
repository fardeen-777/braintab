# BrainTab

Capture ideas, break them into goals, and turn goals into tasks. Mobile-first web app.

- **Stack:** Vite + React + TypeScript, Supabase (Postgres + Auth), GitHub Pages
- **Spec:** BrainTab spec v1.0 (Claude doc)
- **Database:** `supabase/migrations/0001_init.sql` (all tables for all rounds)

## Run locally

```bash
cp .env.example .env.local   # fill in your Supabase URL and key
npm install
npm run dev
```

## Deploy

Every push to `main` builds and deploys to GitHub Pages via `.github/workflows/deploy.yml`.
The Supabase URL and publishable key live in `.env.production`. Both are public by design (they ship inside the app); row-level security protects the data.

## Rounds

1. Foundation: login, ideas, goals + sub-goals, tasks, linking, quick add, task views ← current
2. Daily loop: Today tab, routines, carry forward, continuing tasks, banners
3. Progress and game: roll-up, tracks, XP, levels, streaks, achievements
4. Polish: Brain map, superhero retro-tech theme, PWA install, keep-alive
