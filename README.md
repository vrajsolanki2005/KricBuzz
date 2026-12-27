# Krikbuzz Live

Ball-by-ball cricket live scoring with over predictions, leaderboard, live chat, and an AI match assistant.

---

## Prerequisites

- Node.js 20+
- A [Supabase](https://supabase.com) project
- A Groq API key (free at [console.groq.com](https://console.groq.com)) — or a Gemini API key as fallback

---

## Setup

### 1. Clone and install

```bash
git clone <repo-url>
cd "New folder"

# Install root deps
npm install

# Install server deps
cd server && npm install && cd ..

# Install web deps
cd web && npm install && cd ..
```

### 2. Configure environment

Copy the example and fill in your values:

```bash
cp .env.example .env
```

Then create the two sub-project env files:

**`server/.env`**
```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-anon-key
SUPABASE_SECRET_KEY=your-service-role-key
SEED_ADMIN_EMAIL=admin@example.com
SEED_ADMIN_PASSWORD=Admin@123
PORT=3001
GROQ_API_KEY=gsk_...
```

**`web/.env`**
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-anon-key
```

> Get `SUPABASE_URL` and keys from Supabase dashboard → Project Settings → API.
> `SUPABASE_SECRET_KEY` must be the `service_role` JWT (starts with `eyJ...`), not the `sb_secret_` format key.

### 3. Run database migrations

Go to **Supabase dashboard → SQL Editor** and run each file in order:

| File | Purpose |
|------|---------|
| `supabase/migrations/20240101000000_init.sql` | Creates all tables |
| `supabase/migrations/20240102000000_predictions_scoring.sql` | Adds points column and over_scores table |
| `supabase/migrations/20240103000000_chat_policies.sql` | RLS policies for chat |
| `supabase/migrations/20240104000000_profiles_policies.sql` | RLS policies for profiles |
| `supabase/migrations/20240105000000_create_profile_fn.sql` | Security definer function for profile creation |
| `supabase/migrations/20240106000000_grant_permissions.sql` | Table grants for anon/authenticated roles |
| `supabase/migrations/20240107000000_fix_grants.sql` | Consolidated grants for all tables |

### 4. Seed dummy data

```bash
cd server
npm run seed
```

This creates 3 matches, 4 user accounts, and pre-seeds ball data for 2 live matches.

### 5. Start development servers

Open two terminals:

```bash
# Terminal 1 — backend
cd server
npm run dev

# Terminal 2 — frontend
cd web
npm run dev
```

App runs at `http://localhost:5173`.

### 6. Start live simulation

Log in as admin, then trigger the simulator via browser console:

```js
const token = localStorage.getItem('kb_token');
fetch('/api/matches/demo/simulate', {
  method: 'POST',
  headers: { 'Authorization': `Bearer ${token}` }
}).then(r => r.json()).then(console.log);
```

Balls are generated every 2.5 seconds and pushed to all connected clients over WebSocket.

---

## Test Logins

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@example.com` | `Admin@123` |
| Fan | `fan1@example.com` | `password123` |
| Fan | `fan2@example.com` | `password123` |
| Fan | `fan3@example.com` | `password123` |

Only the admin account can start the simulator (`POST /api/matches/:id/simulate`).

---

## Docker (production)

```bash
docker compose up --build
```

Web serves on port 80, server on port 3001. Nginx proxies `/api` and `/ws` to the server container.

---

## Running Tests

```bash
cd server
npm test
```

87 tests across 7 suites covering REST contract, WebSocket reconnect, prediction locking, chat moderation, scoreboard logic, and the ask/LLM pipeline.

---

## Feature Status

| Feature | Status | Notes |
|---------|--------|-------|
| Signup / Login | Working | JWT auth via Supabase |
| Match list | Working | Shows live and scheduled matches |
| Live ball feed | Working | WebSocket, updates every 2.5s |
| Scoreboard | Working | CRR, RRR, partnership, last 6 balls |
| Over predictions | Working | Opens before each over, locks when over starts |
| Leaderboard | Working | Updates live after each over is scored |
| Live chat | Working | Rate limited (5/10s), blocklist + optional LLM moderation |
| Ask AI | Working | Intent classification + stat lookup, falls back to template if LLM unavailable |
| LLM commentary | Working | Groq (llama3-8b) primary, Gemini fallback, template fallback if both unavailable |
| Reconnect / resume | Working | WS reconnects with exponential backoff, replays missed balls via `since` param |
| Admin simulate | Working | Admin-only, starts ball-by-ball simulator for any match |
| Docker deploy | Working | Multi-stage builds, nginx reverse proxy |
| LLM chat moderation | Partial | Only active if `OPENAI_API_KEY` is set; blocklist always active |

---

## AI Usage Log

All AI features are in `server/src/`:

### `llm.ts` — LLM gateway
- Calls Groq (`llama3-8b-8192`) if `GROQ_API_KEY` is set, otherwise Gemini (`gemini-1.5-flash`)
- 8 second timeout with `Promise.race` to prevent hanging requests
- 429 rate limit errors are surfaced as a typed error code

### `commentary.ts` — Ball commentary generation
- Prompt: asks LLM to write one punchy commentary sentence (max 20 words) given batter, bowler, over, and outcome
- Validation: rejects LLM output that doesn't contain the batter or bowler name (guards against hallucination)
- Fallback: deterministic template line used if LLM fails, times out, or produces invalid output
- Delivery: fire-and-forget after ball is broadcast — sent as a separate `{ type: "commentary" }` WS message

### `routes/ask.ts` — Match Q&A
- Two-step pipeline: classify intent → look up stat → return plain English answer
- Intent classification: LLM chooses from 12 fixed intent keys (`score`, `run_rate`, `top_scorer`, etc.)
- Only the first word of the LLM response is used — prevents prompt injection from embedding instructions in the question
- Question is truncated to 300 chars before being sent to the LLM
- Stat lookup is deterministic (`matchStats.ts`) — LLM only classifies, never generates numbers
- Falls back to `unknown` intent if LLM throws or returns an unrecognised word

### `chat.ts` — Chat moderation
- Layer 1: regex blocklist (always active) — blocks severe abuse words
- Layer 2: LLM moderation via OpenAI `gpt-4o-mini` (only if `OPENAI_API_KEY` is set)
- Message is wrapped in triple-quotes and labelled as data to resist prompt injection
- 3 second timeout — falls back to blocklist-only on timeout or network error
