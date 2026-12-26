/**
 * Shared grounding helpers that prevent AI hallucinations by ensuring any numbers
 * returned by an LLM actually appear in the backend-computed verified fact context.
 */
export function extractNumbers(text: string): string[] {
  const matches = text.match(/\d+(?:\.\d+)?/g);
  return matches ?? [];
}

function normalizeNumberToken(token: string): string {
  const num = Number(token);
  if (!Number.isFinite(num)) return token;
  return String(num);
}

export function areNumericClaimsGrounded(candidate: string, allowedFactsText: string): boolean {
  const allowed = new Set(extractNumbers(allowedFactsText).map(normalizeNumberToken));
  const candidateNumbers = extractNumbers(candidate);

  for (const rawNum of candidateNumbers) {
    if (!allowed.has(normalizeNumberToken(rawNum))) {
      return false;
    }
  }
  return true;
}

export const INSUFFICIENT_DATA_ANSWER = "I don't have enough match data to answer that question.";
