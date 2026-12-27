import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

const {
  mockCreateUser,
  mockDeleteUser,
  mockGetUser,
  mockFrom,
  mockSignIn,
} = vi.hoisted(() => ({
  mockCreateUser: vi.fn(),
  mockDeleteUser: vi.fn(),
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
  mockSignIn: vi.fn(),
}));

vi.mock("../env", () => ({
  env: {
    SUPABASE_URL: "https://test.supabase.co",
    SUPABASE_SECRET_KEY: "test-secret-key",
    SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
    PORT: 3001,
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
  supabaseAnon: {
    auth: { signInWithPassword: mockSignIn },
  },
}));

import { app } from "../app";
import { requireAuth, requireAdmin } from "../middleware";

beforeEach(() => { vi.clearAllMocks(); });

describe("POST /api/auth/signup", () => {
  it("returns 409 on duplicate email", async () => {
    mockCreateUser.mockResolvedValue({
      data: null,
      error: { message: "A user with this email address has already been registered" },
    });

    const res = await request(app)
      .post("/api/auth/signup")
      .send({ email: "a@b.com", password: "password1", name: "Alice" });

    expect(res.status).toBe(409);
    expect(res.body).toHaveProperty("error");
  });
});

describe("POST /api/auth/login", () => {
  it("returns 401 on wrong password", async () => {
    mockSignIn.mockResolvedValue({
      data: { session: null, user: null },
      error: { message: "Invalid login credentials" },
    });

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "a@b.com", password: "wrongpass" });

    expect(res.status).toBe(401);
    expect(res.body).toHaveProperty("error");
  });
});

describe("requireAuth middleware", () => {
  it("returns 401 when Authorization header is missing", async () => {
    app.get("/api/test/auth-guard", requireAuth, (_req, res) => { res.json({ ok: true }); });

    const res = await request(app).get("/api/test/auth-guard");

    expect(res.status).toBe(401);
    expect(res.body).toHaveProperty("error");
  });
});

describe("requireAdmin middleware", () => {
  it("returns 403 when a fan calls an admin route", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1", email: "fan@b.com" } },
      error: null,
    });
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { role: "fan", name: "Fan User" }, error: null }),
    });

    app.get("/api/test/admin-only", requireAuth, requireAdmin, (_req, res) => { res.json({ ok: true }); });

    const res = await request(app)
      .get("/api/test/admin-only")
      .set("Authorization", "Bearer fake-fan-token");

    expect(res.status).toBe(403);
    expect(res.body).toHaveProperty("error");
  });
});
