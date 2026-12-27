import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

const { mockGetUser, mockFrom } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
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
    auth: { admin: {}, getUser: mockGetUser },
    from: mockFrom,
  },
}));

vi.mock("../supabaseAnon", () => ({
  supabaseAnon: { auth: { signInWithPassword: vi.fn() } },
}));

import { app } from "../app";
import { bucketFor, scorePrediction, openOvers } from "../predictions";

const authedUser = { id: "user-1", email: "fan@test.com", role: "fan", name: "Fan" };

function mockAuth() {
  mockGetUser.mockResolvedValue({ data: { user: { id: authedUser.id, email: authedUser.email } }, error: null });
}

function profileChain() {
  return {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data: { role: "fan", name: "Fan" }, error: null }),
  };
}

beforeEach(() => { vi.clearAllMocks(); });

describe("pure: bucketFor", () => {
  it("maps 0-5 correctly", () => {
    expect(bucketFor(0)).toBe("0-5");
    expect(bucketFor(5)).toBe("0-5");
  });
  it("maps 6-10 correctly", () => {
    expect(bucketFor(6)).toBe("6-10");
    expect(bucketFor(10)).toBe("6-10");
  });
  it("maps 11+ correctly", () => {
    expect(bucketFor(11)).toBe("11+");
    expect(bucketFor(20)).toBe("11+");
  });
});

describe("pure: scorePrediction", () => {
  it("exact match scores 10", () => {
    expect(scorePrediction("0-5", "0-5")).toBe(10);
    expect(scorePrediction("6-10", "6-10")).toBe(10);
    expect(scorePrediction("11+", "11+")).toBe(10);
  });
  it("neighbouring bucket scores 3", () => {
    expect(scorePrediction("0-5", "6-10")).toBe(3);
    expect(scorePrediction("6-10", "0-5")).toBe(3);
    expect(scorePrediction("6-10", "11+")).toBe(3);
    expect(scorePrediction("11+", "6-10")).toBe(3);
  });
  it("two buckets apart scores 0", () => {
    expect(scorePrediction("0-5", "11+")).toBe(0);
    expect(scorePrediction("11+", "0-5")).toBe(0);
  });
});

describe("pure: openOvers", () => {
  it("returns next over of current innings and over 1 of innings 2 when in innings 1", () => {
    const open = openOvers(1, 3, 3, 20);
    expect(open).toContainEqual({ innings: 1, over: 4 });
    expect(open).toContainEqual({ innings: 2, over: 1 });
  });
  it("returns current over when no legal balls bowled yet", () => {
    const open = openOvers(1, 3, 0, 20);
    expect(open).toContainEqual({ innings: 1, over: 3 });
  });
  it("does not include innings 2 over 1 when already in innings 2", () => {
    const open = openOvers(2, 5, 2, 20);
    expect(open.every((o) => o.innings === 2)).toBe(true);
  });
  it("does not include next over past maxOvers", () => {
    const open = openOvers(1, 20, 3, 20);
    expect(open.every((o) => !(o.innings === 1 && o.over === 21))).toBe(true);
  });
});

describe("POST /api/matches/:id/predictions — locking", () => {
  it("returns 409 when the over has already started (locked)", async () => {
    mockAuth();

    let ballsCallCount = 0;
    mockFrom.mockImplementation((table: string) => {
      if (table === "profiles") return profileChain();

      if (table === "balls") {
        ballsCallCount++;
        if (ballsCallCount === 1) {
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
        }
        // second balls call: legal count — 2 legal balls means over 3 is locked
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          not: vi.fn().mockResolvedValue({ data: null, count: 2, error: null }),
        };
      }

      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: null, error: null }),
      };
    });

    // Sending over:3 which is the current (locked) over — openOvers returns over:4 and innings:2/over:1
    const res = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", "Bearer token")
      .send({ innings: 1, over: 3, bucket: "0-5" });

    expect(res.status).toBe(409);
    expect(res.body).toHaveProperty("error");
  });

  it("returns 409 on duplicate prediction for the same over", async () => {
    mockAuth();

    let ballsCallCount = 0;
    let predictionsCallCount = 0;
    mockFrom.mockImplementation((table: string) => {
      if (table === "profiles") return profileChain();

      if (table === "balls") {
        ballsCallCount++;
        if (ballsCallCount === 1) {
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
        }
        // 0 legal balls in current over → over 2 is still open
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          not: vi.fn().mockResolvedValue({ data: null, count: 0, error: null }),
        };
      }

      if (table === "over_scores") {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: null, error: null }),
        };
      }

      if (table === "predictions") {
        predictionsCallCount++;
        // first predictions call = duplicate check → return existing row
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: { id: 99 }, error: null }),
        };
      }

      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: null, error: null }),
      };
    });

    // over:2 with 0 legal balls → openOvers returns [{innings:1,over:2},{innings:2,over:1}]
    const res = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", "Bearer token")
      .send({ innings: 1, over: 2, bucket: "6-10" });

    expect(res.status).toBe(409);
    expect(res.body).toHaveProperty("error");
  });
});
