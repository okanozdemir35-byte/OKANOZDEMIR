export function scoreClass(score) {
  if (score == null) return "neutral";
  if (score < 60) return "low";
  if (score < 80) return "mid";
  return "high";
}

export function scoreLabel(score) {
  if (score == null) return "-";
  return `${Number(score).toFixed(1)}`;
}
