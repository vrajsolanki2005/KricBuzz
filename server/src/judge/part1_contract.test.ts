/**
 * HACKATHON JUDGE — Part 1
 * Covers: full REST contract, role checks, 429 rate-limit, 422 moderation, prediction locking
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

const { mockCreateUser, mockDeleteUser, mockGetUser, mockFrom, mockSignIn, mockLlmModerate } =
  vi.hoisted(() => ({
    mockCreateUser: vi.fn(),
    mockDeleteUser: vi.fn(),
    mockGetUser: vi.fn(),
    mockFrom: vi.fn(),
    mockSignIn: vi.fn(),
    mockLlmModerate: vi.fn(),
  }));

vi.mock("../env", () => ({
  env: {
    SUPABASE_URL: "https://test.supabase.co",
    SUPABASE_SECRET_KEY: "test-secret-key",
    SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
    PORT: 0,
  },
}));

vi.mock("../supabase", () => ({
  supabase: {
    auth: {
      admin: { createUser: mockCreateUser, deleteUser: mockDeleteUser },
      getUser: mockGetUser,
    },
    from: mockFrom,
  },
}));

vi.mock("../supabaseAnon", () => ({
  supabaseAnon: { auth: { signInWithPassword: mockSignIn } },
}));

vi.mock("../chat", async (importOriginal) => {
  const real = await importOriginal<typeof import("../chat")>();
  return { ...real, llmModerate: mockLlmModerate };
});

import { app } from "../app";

function defaultChain() {
  return {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    not: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data: null, error: null }),
    insert: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
  };
}

function authAs(role = "fan", uid = "u1") {
  mockGetUser.mockResolvedValue({
    data: { user: { id: uid, email: `${uid}@test.com` } },
    error: null,
  });
  mockFrom.mockImplementation((table: string) => {
    if (table === "profiles")
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: { role, name: "Tester" }, error: null }),
      };
    return defaultChain();
  });
}

beforeEach(() => vi.clearAllMocks());

// ── 1. Health ─────────────────────────────────────────────────────────────────
describe("CONTRACT: GET /api/health", () => {
  it("200 { status: ok }", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "ok" });
  });
});

// ── 2. Signup ─────────────────────────────────────────────────────────────────
describe("CONTRACT: POST /api/auth/signup", () => {
  it("201 + token on success", async () => {
    mockCreateUser.mockResolvedValue({ data: { user: { id: "uid1" } }, error: null });
    mockFrom.mockReturnValue({ insert: vi.fn().mockResolvedValue({ error: null }) });
    mockSignIn.mockResolvedValue({
      data: { session: { access_token: "tok" }, user: { id: "uid1" } },
      error: null,
    });
    const res = await request(app)
      .post("/api/auth/signup")
      .send({ email: "new@test.com", password: "password1", name: "New" });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("token");
    expect(res.body.user).toMatchObject({ role: "fan" });
  });

  it("400 on missing name", async () => {
    const res = await request(app)
      .post("/api/auth/signup")
      .send({ email: "a@b.com", password: "password1" });
    expect(res.status).toBe(400);
  });

  it("400 on weak password (<8 chars)", async () => {
    const res = await request(app)
      .post("/api/auth/signup")
      .send({ email: "a@b.com", password: "short", name: "X" });
    expect(res.status).toBe(400);
  });

  it("409 on duplicate email", async () => {
    mockCreateUser.mockResolvedValue({
      data: null,
      error: { message: "A user with this email address has already been registered" },
    });
    const res = await request(app)
      .post("/api/auth/signup")
      .send({ email: "dup@test.com", password: "password1", name: "Dup" });
    expect(res.status).toBe(409);
  });
});

// ── 3. Login ──────────────────────────────────────────────────────────────────
describe("CONTRACT: POST /api/auth/login", () => {
  it("200 + token on success", async () => {
    mockSignIn.mockResolvedValue({
      data: { session: { access_token: "tok-login" }, user: { id: "u1" } },
      error: null,
    });
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { name: "Fan", role: "fan" }, error: null }),
    });
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "fan@test.com", password: "password1" });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("token");
    expect(res.body.user).toHaveProperty("role");
  });

  it("401 on wrong credentials", async () => {
    mockSignIn.mockResolvedValue({
      data: { session: null, user: null },
      error: { message: "Invalid login credentials" },
    });
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "fan@test.com", password: "wrong" });
    expect(res.status).toBe(401);
  });
});

// ── 4. Matches list ───────────────────────────────────────────────────────────
describe("CONTRACT: GET /api/matches", () => {
  it("200 + { matches: [] }", async () => {
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
    });
    const res = await request(app).get("/api/matches");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.matches)).toBe(true);
  });
});

// ── 5. Balls replay ───────────────────────────────────────────────────────────
describe("CONTRACT: GET /api/matches/:id/balls", () => {
  it("200 + { balls: [] }", async () => {
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      gt: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
    });
    const res = await request(app).get("/api/matches/demo/balls");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.balls)).toBe(true);
  });

  it("400 on non-integer since param", async () => {
    const res = await request(app).get("/api/matches/demo/balls?since=abc");
    expect(res.status).toBe(400);
  });

  it("returns only balls after ?since=", async () => {
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      gt: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [{ seq: 5 }], error: null }),
    });
    const res = await request(app).get("/api/matches/demo/balls?since=4");
    expect(res.status).toBe(200);
    expect(res.body.balls).toHaveLength(1);
  });
});

// ── 6. Role checks ────────────────────────────────────────────────────────────
describe("ROLE CHECK: POST /api/matches/:id/simulate", () => {
  it("401 with no token", async () => {
    const res = await request(app).post("/api/matches/demo/simulate");
    expect(res.status).toBe(401);
  });

  it("403 when fan calls admin endpoint", async () => {
    authAs("fan");
    const res = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", "Bearer fan-token");
    expect(res.status).toBe(403);
  });

  it("200 when admin calls simulate", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "admin1", email: "a@t.com" } }, error: null });
    mockFrom.mockImplementation((table: string) => {
      if (table === "profiles")
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: { role: "admin", name: "Admin" }, error: null }),
        };
      if (table === "matches")
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: { id: "demo" }, error: null }),
        };
      return defaultChain();
    });
    const res = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", "Bearer admin-token");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ started: true });
  });
});

// ── 7. Prediction locking ─────────────────────────────────────────────────────
describe("PREDICTION LOCKING: POST /api/matches/:id/predictions", () => {
  it("401 without token", async () => {
    const res = await request(app)
      .post("/api/matches/demo/predictions")
      .send({ innings: 1, over: 2, bucket: "0-5" });
    expect(res.status).toBe(401);
  });

  it("400 on invalid bucket value", async () => {
    authAs("fan");
    const res = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", "Bearer tok")
      .send({ innings: 1, over: 2, bucket: "bad-bucket" });
    expect(res.status).toBe(400);
  });

  it("409 when over is locked (already in progress)", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1", email: "f@t.com" } }, error: null });
    let bc = 0;
    mockFrom.mockImplementation((table: string) => {
      if (table === "profiles")
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: { role: "fan", name: "Fan" }, error: null }),
        };
      if (table === "balls") {
        bc++;
        if (bc === 1)
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            limit: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({
              data: { innings: 1, over: 3, cycle: 1, extra_type: null },
              error: null,
            }),
          };
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          not: vi.fn().mockResolvedValue({ data: null, count: 2, error: null }),
        };
      }
      return defaultChain();
    });
    const res = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", "Bearer tok")
      .send({ innings: 1, over: 3, bucket: "0-5" });
    expect(res.status).toBe(409);
  });

  it("409 on duplicate prediction for same over", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1", email: "f@t.com" } }, error: null });
    let bc = 0;
    mockFrom.mockImplementation((table: string) => {
      if (table === "profiles")
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: { role: "fan", name: "Fan" }, error: null }),
        };
      if (table === "balls") {
        bc++;
        if (bc === 1)
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            limit: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({
              data: { innings: 1, over: 2, cycle: 1, extra_type: null },
              error: null,
            }),
          };
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          not: vi.fn().mockResolvedValue({ data: null, count: 0, error: null }),
        };
      }
      if (table === "over_scores")
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: null, error: null }),
        };
      if (table === "predictions")
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: { id: 99 }, error: null }),
        };
      return defaultChain();
    });
    const res = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", "Bearer tok")
      .send({ innings: 1, over: 2, bucket: "6-10" });
    expect(res.status).toBe(409);
  });
});

// ── 8. Leaderboard ────────────────────────────────────────────────────────────
describe("CONTRACT: GET /api/matches/:id/predictions/leaderboard", () => {
  it("200 + { leaderboard: [] }", async () => {
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockResolvedValue({ data: [], error: null }),
    });
    const res = await request(app).get("/api/matches/demo/predictions/leaderboard");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.leaderboard)).toBe(true);
  });
});

// ── 9. Chat moderation ────────────────────────────────────────────────────────
describe("MODERATION: POST /api/matches/:id/chat", () => {
  it("401 without token", async () => {
    const res = await request(app).post("/api/matches/demo/chat").send({ text: "hello" });
    expect(res.status).toBe(401);
  });

  it("400 on empty text", async () => {
    authAs("fan");
    const res = await request(app)
      .post("/api/matches/demo/chat")
      .set("Authorization", "Bearer tok")
      .send({ text: "" });
    expect(res.status).toBe(400);
  });

  it("422 on blocklisted word", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "mod-u1", email: "m@t.com" } }, error: null });
    mockLlmModerate.mockResolvedValue("pass");
    mockFrom.mockImplementation((table: string) => {
      if (table === "profiles")
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: { role: "fan", name: "Fan" }, error: null }),
        };
      return defaultChain();
    });
    const res = await request(app)
      .post("/api/matches/demo/chat")
      .set("Authorization", "Bearer tok")
      .send({ text: "you are such an asshole" });
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ error: "message rejected" });
  });

  it("422 when LLM moderator returns block", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "mod-u2", email: "m2@t.com" } }, error: null });
    mockLlmModerate.mockResolvedValue("block");
    mockFrom.mockImplementation((table: string) => {
      if (table === "profiles")
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: { role: "fan", name: "Fan" }, error: null }),
        };
      return defaultChain();
    });
    const res = await request(app)
      .post("/api/matches/demo/chat")
      .set("Authorization", "Bearer tok")
      .send({ text: "clean text that LLM blocks" });
    expect(res.status).toBe(422);
  });

  it("201 on valid message", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "chat-ok", email: "ok@t.com" } }, error: null });
    mockLlmModerate.mockResolvedValue("pass");
    mockFrom.mockImplementation((table: string) => {
      if (table === "profiles")
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: { role: "fan", name: "Fan" }, error: null }),
        };
      if (table === "chat_messages")
        return {
          insert: vi.fn().mockReturnThis(),
          select: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({
            data: {
              id: 1, match_id: "demo", user_id: "chat-ok",
              message: "great shot!", created_at: new Date().toISOString(),
            },
            error: null,
          }),
        };
      return defaultChain();
    });
    const res = await request(app)
      .post("/api/matches/demo/chat")
      .set("Authorization", "Bearer tok")
      .send({ text: "great shot!" });
    expect(res.status).toBe(201);
    expect(res.body.message).toHaveProperty("id");
  });
});

// ── 10. Rate limit 429 ────────────────────────────────────────────────────────
describe("RATE LIMIT: 429 after 5 messages per 10 s", () => {
  it("6th message in window returns 429", async () => {
    const uid = `rl-${Date.now()}`;
    mockGetUser.mockResolvedValue({ data: { user: { id: uid, email: "rl@t.com" } }, error: null });
    mockLlmModerate.mockResolvedValue("pass");
    mockFrom.mockImplementation((table: string) => {
      if (table === "profiles")
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: { role: "fan", name: "Fan" }, error: null }),
        };
      if (table === "chat_messages")
        return {
          insert: vi.fn().mockReturnThis(),
          select: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({
            data: { id: 1, match_id: "demo", user_id: uid, message: "hi", created_at: new Date().toISOString() },
            error: null,
          }),
        };
      return defaultChain();
    });

    const send = () =>
      request(app)
        .post("/api/matches/demo/chat")
        .set("Authorization", "Bearer tok")
        .send({ text: "hi" });

    for (let i = 0; i < 5; i++) {
      const r = await send();
      expect(r.status).toBe(201);
    }
    const r6 = await send();
    expect(r6.status).toBe(429);
    expect(r6.body).toMatchObject({ error: "rate limit exceeded" });
  });
});

// ── 11. Chat history ──────────────────────────────────────────────────────────
describe("CONTRACT: GET /api/matches/:id/chat", () => {
  it("200 + { messages: [] }", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "chat_messages")
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockReturnThis(),
          limit: vi.fn().mockResolvedValue({ data: [], error: null }),
        };
      if (table === "profiles")
        return {
          select: vi.fn().mockReturnThis(),
          in: vi.fn().mockResolvedValue({ data: [], error: null }),
        };
      return defaultChain();
    });
    const res = await request(app).get("/api/matches/demo/chat");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.messages)).toBe(true);
  });
});

// ── 12. Ask ───────────────────────────────────────────────────────────────────
describe("CONTRACT: POST /api/matches/:id/ask", () => {
  it("400 on missing question", async () => {
    const res = await request(app).post("/api/matches/demo/ask").send({});
    expect(res.status).toBe(400);
  });

  it("200 + { answer: string }", async () => {
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
    });
    const res = await request(app)
      .post("/api/matches/demo/ask")
      .send({ question: "What is the score?" });
    expect(res.status).toBe(200);
    expect(typeof res.body.answer).toBe("string");
  });
});
