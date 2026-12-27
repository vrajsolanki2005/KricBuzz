export type Bucket = "0-5" | "6-10" | "11+";

const BUCKETS: Bucket[] = ["0-5", "6-10", "11+"];

export function bucketFor(runs: number): Bucket {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

export function bucketIndex(bucket: Bucket): number {
  return BUCKETS.indexOf(bucket);
}

export function scorePrediction(predicted: Bucket, actual: Bucket): number {
  const diff = Math.abs(bucketIndex(predicted) - bucketIndex(actual));
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

export type OpenOvers = { innings: number; over: number }[];

export function openOvers(
  currentInnings: number,
  currentOver: number,
  legalInCurrentOver: number,
  maxOvers: number
): OpenOvers {
  const result: OpenOvers = [];

  const nextOver = legalInCurrentOver > 0 ? currentOver + 1 : currentOver;

  if (nextOver <= maxOvers) {
    result.push({ innings: currentInnings, over: nextOver });
  }

  if (currentInnings === 1) {
    result.push({ innings: 2, over: 1 });
  }

  return result;
}
