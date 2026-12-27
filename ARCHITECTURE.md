# Architecture

## System Diagram

```
Browser (React + Vite)
        │
        │  HTTP /api/*          WebSocket /ws?matchId=X&since=N
        │                                │
        ▼                                ▼
┌─────────────────────────────────────────────────┐
│                  Express Server                  │
│                  (Node.js / TypeScript)          │
│                                                  │
│  ┌──────────┐  ┌──────────┐  ┌───────────────┐  │
│  │  Routes  │  │    WS    │  │   Simulator   │  │
│  │ /auth    │  │ handler  │  │  (in-process) │  │
│  │ /matches │  │          │  │  2.5s ticker  │  │
│  │ /predict │  │          │  └──────┬────────┘  │
│  │ /chat    │  │          │         │ EventEmitter│
│  │ /ask     │  └────┬─────┘         │ matchEvents│
│  └────┬─────┘       │◄──────────────┘           │
│       │             │                            │
│  ┌────▼─────────────▼──────────────────────┐    │
│  │           Supabase JS Client             │    │
│  └────────────────────┬────────────────────┘    │
└───────────────────────│────────────────────────-┘
                        │  HTTPS (PostgREST + Auth)
                        ▼
              ┌──────────────────┐
              │    Supabase      │
              │  ┌────────────┐  │
              │  │ PostgreSQL │  │
              │  └────────────┘  │
              │  ┌────────────┐  │
              │  │  Auth      │  │
              │  └────────────┘  │
              └──────────────────┘
                        │
              ┌─────────▼────────┐
              │   LLM APIs       │
              │  Groq / Gemini   │
              │  (commentary,    │
              │   ask, moderate) │
              └──────────────────┘
```

### Request flows

**Login:**
```
Browser → POST /api/auth/login → supabaseAnon.signInWithPassword
       → fetch profile from profiles table → return JWT + user
```

**Live match:**
```
Browser → WS /ws?matchId=demo&since=0
       → server replays stored balls from DB
       → simulator ticks every 2.5s → saves ball to DB
       → emits matchEvents("ball") → WS handler pushes to all clients
       → commentary generated async → pushed as separate WS message
```

**Prediction:**
```
Browser → POST /api/matches/:id/predictions/
       → check openOvers() → insert prediction
       → simulator emits over_end → scoreOver() runs
       → updates prediction points → emits leaderboard via WS
```

**Ask AI:**
```
Browser → POST /api/matches/:id/ask { question }
       → fetch all balls from DB → computeStats()
       → LLM classifies intent (1 word) → buildAnswer(intent, stats)
       → return plain English answer
```

---

## Data Model

```
auth.users (Supabase managed)
  id          uuid PK
  email       text
  created_at  timestamptz

profiles
  id          uuid PK → auth.users.id
  name        text NOT NULL
  role        text CHECK (fan | admin)
  created_at  timestamptz

matches
  id          text PK          e.g. "demo", "match2"
  team_a      text
  team_b      text
  status      text             scheduled | live | completed
  created_at  timestamptz

balls
  id          bigint IDENTITY PK
  match_id    text → matches.id
  seq         integer          global sequence per match, used for WS resume
  cycle       integer          increments each time a match restarts
  innings     integer          1 or 2
  over        integer          1–20
  delivery    integer          ball number within over (including extras)
  batter      text
  bowler      text
  runs_bat    integer
  extras      integer
  extra_type  text NULL        wide | no_ball | null
  wicket      boolean
  commentary  text NULL
  UNIQUE (match_id, seq)

predictions
  id          bigint IDENTITY PK
  match_id    text → matches.id
  cycle       integer
  innings     integer
  over        integer
  user_id     uuid → auth.users.id
  prediction  text             0-5 | 6-10 | 11+
  points      integer NULL     null until scored
  created_at  timestamptz
  UNIQUE (match_id, cycle, innings, over, user_id)

over_scores
  id          bigint IDENTITY PK
  match_id    text → matches.id
  cycle       integer
  innings     integer
  over        integer
  runs        integer
  scored_at   timestamptz
  UNIQUE (match_id, cycle, innings, over)

chat_messages
  id          bigint IDENTITY PK
  match_id    text → matches.id
  user_id     uuid → auth.users.id
  message     text
  created_at  timestamptz
```

### Key relationships

- `balls.seq` is the WebSocket resume cursor — clients reconnect with `?since=N` to get only missed balls
- `cycle` allows a match to be replayed without deleting old data — each new simulation run increments the cycle
- `over_scores` is written once per over (unique constraint) — idempotent scoring via `ON CONFLICT DO NOTHING`
- `predictions.points` is null until the over completes, then set to 10 / 3 / 0 based on bucket distance

---

## Trade-offs

### Simulator runs in-process (not a separate worker)
**Chose:** EventEmitter inside the Express process to emit balls directly to the WS handler without a message broker.
**Trade-off:** Restarting the server stops all active simulators. A Redis pub/sub or separate worker process would survive restarts and scale across multiple server instances, but adds significant infrastructure complexity for a single-server deployment.

### WebSocket over Supabase Realtime
**Chose:** Raw `ws` WebSocket server attached to the same HTTP server.
**Trade-off:** Supabase Realtime would give free horizontal scaling and reconnect handling, but adds a dependency on Supabase's subscription limits and introduces latency through their relay. The custom WS server gives full control over the `since` resume protocol and ball delivery ordering.

### LLM for intent classification only, not answer generation
**Chose:** LLM classifies the question into one of 12 fixed intents; all answers are built deterministically from computed stats.
**Trade-off:** Answers are limited to the 12 supported intents. A fully generative approach would handle more question types but would hallucinate numbers — unacceptable for a live scoreboard. The hybrid approach is safe and fast.

### Supabase `sb_secret_` key vs service role JWT
**Chose:** Work around the `sb_secret_` key's lack of `service_role` Postgres privileges by using a `SECURITY DEFINER` RPC function for profile creation and explicit `GRANT ALL` on all tables.
**Trade-off:** The `eyJ...` service role JWT bypasses RLS entirely and is simpler. The workaround is necessary when the Supabase project uses the newer API key format that doesn't embed the `service_role` Postgres role claim.

### Single `balls` table for all innings and cycles
**Chose:** All deliveries for all innings and match cycles in one table, filtered by `cycle` and `innings`.
**Trade-off:** Queries always need `WHERE match_id = ? AND cycle = ?` filters. A separate table per innings would be simpler to query but makes resuming a restarted match harder and complicates the WS `since` cursor which is global per match.

### In-memory rate limiting for chat
**Chose:** `Map<userId, timestamp[]>` in the Node.js process.
**Trade-off:** Rate limit state is lost on server restart and doesn't work across multiple server instances. Redis would solve both, but is unnecessary for a single-server deployment.

### Prediction scoring via EventEmitter
**Chose:** `over_end` event triggers `scoreOver()` which updates all predictions for that over in a loop.
**Trade-off:** Sequential `await` updates per prediction row. A single `UPDATE ... WHERE` with a CASE expression would be more efficient at scale, but the loop is simpler and correct for the expected number of predictions per over.
