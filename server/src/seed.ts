import "dotenv/config";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";

const envSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_SECRET_KEY: z.string().min(1),
  SEED_ADMIN_EMAIL: z.string().email(),
  SEED_ADMIN_PASSWORD: z.string().min(8),
});

const env = envSchema.parse(process.env);
const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY);

// ── Teams ─────────────────────────────────────────────────────────────────────
const TEAM_A = [
  "Arjun Mehta", "Rohan Das", "Vikram Nair", "Suresh Pillai", "Kiran Rao",
  "Deepak Joshi", "Manish Tiwari", "Rahul Bose", "Anil Sharma", "Pradeep Kumar", "Sanjay Gupta",
];
const TEAM_B = [
  "Carlos Rivera", "Marco Silva", "Diego Reyes", "Luis Morales", "Pedro Vega",
  "Andres Torres", "Felipe Ruiz", "Javier Mendez", "Roberto Diaz", "Miguel Flores", "Hector Romero",
];
const TEAM_C = [
  "James Anderson", "Ben Stokes", "Joe Root", "Jonny Bairstow", "Harry Brook",
  "Stuart Broad", "Mark Wood", "Ollie Pope", "Zak Crawley", "Chris Woakes", "Moeen Ali",
];
const TEAM_D = [
  "Pat Cummins", "Steve Smith", "David Warner", "Marnus Labuschagne", "Travis Head",
  "Mitchell Starc", "Josh Hazlewood", "Alex Carey", "Cameron Green", "Nathan Lyon", "Adam Zampa",
];

const BOWLERS_B = TEAM_B.slice(6);
const BOWLERS_D = TEAM_D.slice(6);

// ── Matches ───────────────────────────────────────────────────────────────────
const MATCHES = [
  { id: "demo",    team_a: "Falcons",   team_b: "Condors",   status: "live" },
  { id: "match2",  team_a: "Lions",     team_b: "Tigers",    status: "live" },
  { id: "match3",  team_a: "Eagles",    team_b: "Sharks",    status: "scheduled" },
];

// ── Ball generation ───────────────────────────────────────────────────────────
type BallRow = {
  match_id: string; seq: number; cycle: number; innings: number;
  over: number; delivery: number; batter: string; bowler: string;
  runs_bat: number; extras: number; extra_type: string | null;
  wicket: boolean; commentary: string;
};

function weightedRuns(): number {
  const r = Math.random();
  if (r < 0.30) return 0;
  if (r < 0.55) return 1;
  if (r < 0.68) return 2;
  if (r < 0.75) return 3;
  if (r < 0.88) return 4;
  if (r < 0.95) return 6;
  return 1;
}

function generateBalls(
  matchId: string,
  batters: string[],
  bowlers: string[],
  numOvers: number,
  innings: number,
  startSeq: number
): BallRow[] {
  const balls: BallRow[] = [];
  let seq = startSeq;
  let batterIdx = 0;
  let nonStrikerIdx = 1;
  let wickets = 0;
  let bowlerIdx = 0;
  let delivery = 1;

  for (let over = 1; over <= numOvers; over++) {
    const bowler = bowlers[bowlerIdx % bowlers.length];
    bowlerIdx++;
    let legalInOver = 0;

    while (legalInOver < 6) {
      const roll = Math.random();
      let runs_bat = 0, extras = 0, extra_type: string | null = null;
      let wicket = false, commentary = "";

      if (roll < 0.05) {
        extras = 1; extra_type = "wide"; commentary = "Wide ball";
      } else if (roll < 0.08) {
        extras = 1; extra_type = "no_ball"; commentary = "No ball";
      } else if (roll < 0.14 && wickets < 9) {
        wicket = true; commentary = `Wicket! ${batters[batterIdx]} is out, bowled by ${bowler}.`;
        wickets++;
        batterIdx = wickets + 1;
        legalInOver++;
      } else {
        runs_bat = weightedRuns();
        commentary = runs_bat === 6 ? `Six! ${batters[batterIdx]} launches one over the boundary!`
          : runs_bat === 4 ? `Four! ${batters[batterIdx]} drives it to the fence!`
          : runs_bat === 0 ? `Dot ball. ${bowler} beats ${batters[batterIdx]}.`
          : `${batters[batterIdx]} picks up ${runs_bat} run${runs_bat > 1 ? "s" : ""} off ${bowler}.`;
        if (runs_bat % 2 === 1) {
          [batterIdx, nonStrikerIdx] = [nonStrikerIdx, batterIdx];
        }
        legalInOver++;
      }

      balls.push({
        match_id: matchId, seq, cycle: 1, innings, over, delivery,
        batter: batters[Math.min(batterIdx, batters.length - 1)],
        bowler, runs_bat, extras, extra_type, wicket, commentary,
      });
      seq++;
      delivery++;
    }
    // rotate strike at end of over
    [batterIdx, nonStrikerIdx] = [nonStrikerIdx, batterIdx];
  }
  return balls;
}

// ── Seed ──────────────────────────────────────────────────────────────────────
async function seed() {
  // 1. Upsert matches
  const { error: matchError } = await supabase.from("matches").upsert(MATCHES);
  if (matchError) throw new Error(`matches upsert: ${matchError.message}`);
  console.log("✓ matches upserted");

  // 2. Admin user
  const { data: adminUser, error: userError } = await supabase.auth.admin.createUser({
    email: env.SEED_ADMIN_EMAIL,
    password: env.SEED_ADMIN_PASSWORD,
    email_confirm: true,
  });
  if (userError && !userError.message.includes("already been registered")) {
    throw new Error(`admin user: ${userError.message}`);
  }

  const adminId = adminUser?.user?.id;
  if (adminId) {
    const { error: profileError } = await supabase.rpc("create_profile", {
      user_id: adminId,
      user_name: "Admin",
      user_role: "admin",
    });
    if (profileError) throw new Error(`admin profile: ${profileError.message}`);
    console.log("✓ admin profile upserted");
  } else {
    console.log("✓ admin already exists");
  }

  // 3. Seed fan users with profiles
  const fanUsers = [
    { email: "fan1@example.com", name: "Rahul Fan" },
    { email: "fan2@example.com", name: "Priya Fan" },
    { email: "fan3@example.com", name: "Amit Fan" },
  ];

  for (const fan of fanUsers) {
    const { data: fanUser, error: fanError } = await supabase.auth.admin.createUser({
      email: fan.email,
      password: "password123",
      email_confirm: true,
    });
    if (fanError && !fanError.message.includes("already been registered")) {
      console.warn(`  skipping ${fan.email}: ${fanError.message}`);
      continue;
    }
    if (fanUser?.user?.id) {
      await supabase.rpc("create_profile", {
        user_id: fanUser.user.id,
        user_name: fan.name,
        user_role: "fan",
      });
      console.log(`✓ fan profile: ${fan.name}`);
    }
  }

  // 4. Seed balls for "demo" match (Falcons vs Condors) — 8 overs inn1, 5 overs inn2
  const { count: existingBalls } = await supabase
    .from("balls").select("id", { count: "exact", head: true }).eq("match_id", "demo");

  if (!existingBalls || existingBalls === 0) {
    const inn1Balls = generateBalls("demo", TEAM_A, BOWLERS_B, 8, 1, 1);
    const inn2Balls = generateBalls("demo", TEAM_B, BOWLERS_B, 5, 2, inn1Balls.length + 1);
    const allBalls = [...inn1Balls, ...inn2Balls];

    // insert in chunks of 50
    for (let i = 0; i < allBalls.length; i += 50) {
      const { error } = await supabase.from("balls").insert(allBalls.slice(i, i + 50));
      if (error) throw new Error(`balls insert: ${error.message}`);
    }
    console.log(`✓ demo match: ${allBalls.length} balls seeded`);

    // seed over_scores for completed overs in inn1
    const overScores = [];
    for (let over = 1; over <= 8; over++) {
      const overBalls = inn1Balls.filter(b => b.over === over);
      const runs = overBalls.reduce((s, b) => s + b.runs_bat + b.extras, 0);
      overScores.push({ match_id: "demo", cycle: 1, innings: 1, over, runs });
    }
    const { error: osError } = await supabase.from("over_scores").upsert(overScores);
    if (osError) console.warn(`  over_scores: ${osError.message}`);
    else console.log("✓ demo over_scores seeded");
  } else {
    console.log(`✓ demo match already has ${existingBalls} balls, skipping`);
  }

  // 5. Seed balls for "match2" (Lions vs Tigers) — 12 overs inn1 only
  const { count: existingBalls2 } = await supabase
    .from("balls").select("id", { count: "exact", head: true }).eq("match_id", "match2");

  if (!existingBalls2 || existingBalls2 === 0) {
    const inn1Balls = generateBalls("match2", TEAM_C, BOWLERS_D, 12, 1, 1);
    for (let i = 0; i < inn1Balls.length; i += 50) {
      const { error } = await supabase.from("balls").insert(inn1Balls.slice(i, i + 50));
      if (error) throw new Error(`match2 balls insert: ${error.message}`);
    }
    console.log(`✓ match2: ${inn1Balls.length} balls seeded`);
  } else {
    console.log(`✓ match2 already has ${existingBalls2} balls, skipping`);
  }

  // 6. Seed some chat messages for demo match
  // (requires a real user_id — skip if no fans were created)
  console.log("\n✓ seed complete");
  console.log("\nLogin credentials:");
  console.log(`  Admin : ${env.SEED_ADMIN_EMAIL} / ${env.SEED_ADMIN_PASSWORD}`);
  console.log("  Fan 1 : fan1@example.com / password123");
  console.log("  Fan 2 : fan2@example.com / password123");
  console.log("  Fan 3 : fan3@example.com / password123");
}

seed().catch((err) => {
  console.error("seed failed:", err.message);
  process.exit(1);
});
