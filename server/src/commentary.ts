import { llmComplete } from "./llm";
import type { BallRow } from "./simulator";

function templateLine(ball: BallRow): string {
  if (ball.wicket) return `Wicket! ${ball.batter} is out, bowled by ${ball.bowler}.`;
  if (ball.runs_bat === 6) return `Six! ${ball.batter} launches one over the boundary off ${ball.bowler}.`;
  if (ball.runs_bat === 4) return `Four! ${ball.batter} drives it to the fence off ${ball.bowler}.`;
  if (ball.extra_type === "wide") return `Wide ball from ${ball.bowler}.`;
  if (ball.extra_type === "no_ball") return `No ball from ${ball.bowler}.`;
  if (ball.runs_bat === 0) return `Dot ball. ${ball.bowler} beats ${ball.batter}.`;
  return `${ball.batter} picks up ${ball.runs_bat} run${ball.runs_bat > 1 ? "s" : ""} off ${ball.bowler}.`;
}

function buildPrompt(ball: BallRow): string {
  const outcome = ball.wicket
    ? "wicket"
    : ball.extra_type
    ? ball.extra_type
    : `${ball.runs_bat} runs`;
  return (
    `You are a cricket commentator. Write exactly one punchy commentary sentence (max 20 words) ` +
    `for this delivery. Batter: ${ball.batter}. Bowler: ${ball.bowler}. ` +
    `Over: ${ball.over}.${ball.delivery}. Outcome: ${outcome}. ` +
    `Reply with only the commentary sentence, nothing else.`
  );
}

export async function generateCommentary(ball: BallRow): Promise<string> {
  try {
    const text = await llmComplete(buildPrompt(ball));
    // Validate: must contain batter name or bowler name (guards against hallucination / injection)
    if (!text || (!text.includes(ball.batter) && !text.includes(ball.bowler))) {
      return templateLine(ball);
    }
    return text;
  } catch {
    return templateLine(ball);
  }
}

/** Fire-and-forget: generate commentary after a ball is broadcast, emit result via callback. */
export function queueCommentary(
  ball: BallRow,
  emit: (seq: number, text: string) => void
): void {
  generateCommentary(ball).then((text) => emit(ball.seq, text)).catch(() => {
    emit(ball.seq, templateLine(ball));
  });
}
