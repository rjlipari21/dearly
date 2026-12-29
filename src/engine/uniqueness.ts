import type { HistoryEntry, UniquenessReport } from '../types';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'by', 'from', 'is', 'am', 'are', 'was', 'were', 'be', 'been',
  'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
  'should', 'may', 'might', 'shall', 'can', 'i', 'me', 'my', 'myself', 'we',
  'our', 'you', 'your', 'yours', 'it', 'its', 'that', 'this', 'these', 'those',
  'just', 'so', 'very', 'too', 'really', 'about', 'up', 'out', 'as', 'into',
]);

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(text: string): string[] {
  const normalized = normalizeText(text);
  if (!normalized) return [];
  return normalized.split(' ').filter(Boolean);
}

export function contentTokens(text: string): string[] {
  return tokenize(text).filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

export function extractNGrams(tokens: string[], n: number): Set<string> {
  const grams = new Set<string>();
  if (tokens.length < n) {
    if (tokens.length > 0) grams.add(tokens.join(' '));
    return grams;
  }
  for (let i = 0; i <= tokens.length - n; i += 1) {
    grams.add(tokens.slice(i, i + n).join(' '));
  }
  return grams;
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function cosineSimilarity(tokensA: string[], tokensB: string[]): number {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  const freqA = new Map<string, number>();
  const freqB = new Map<string, number>();

  for (const t of tokensA) freqA.set(t, (freqA.get(t) ?? 0) + 1);
  for (const t of tokensB) freqB.set(t, (freqB.get(t) ?? 0) + 1);

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const [token, countA] of freqA.entries()) {
    normA += countA * countA;
    const countB = freqB.get(token);
    if (countB) dot += countA * countB;
  }
  for (const countB of freqB.values()) {
    normB += countB * countB;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function getOpeningSignature(text: string, wordCount = 3): string {
  const tokens = tokenize(text);
  return tokens.slice(0, Math.min(wordCount, tokens.length)).join(' ');
}

export interface PastReference {
  id: string;
  text: string;
}

/**
 * Computes how unique a candidate message is relative to all previously sent/generated texts.
 * Combines trigram/bigram Jaccard overlap, content-word cosine similarity, and opening-phrase checks.
 */
export function evaluateUniqueness(
  candidate: string,
  pastMessages: PastReference[],
  threshold = 72
): UniquenessReport {
  const cleanCandidate = normalizeText(candidate);
  if (!cleanCandidate) {
    return {
      score: 0,
      isUnique: false,
      maxSimilarity: 1,
      repeatedPhrases: [],
      openingClashes: false,
    };
  }

  if (pastMessages.length === 0) {
    return {
      score: 100,
      isUnique: true,
      maxSimilarity: 0,
      repeatedPhrases: [],
      openingClashes: false,
    };
  }

  const candTokens = tokenize(candidate);
  const candContent = contentTokens(candidate);
  const candBigrams = extractNGrams(candTokens, 2);
  const candTrigrams = extractNGrams(candTokens, 3);
  const candOpening = getOpeningSignature(candidate, 3);

  let maxSimilarity = 0;
  let closestMatchId: string | undefined;
  let closestMatchPreview: string | undefined;
  let openingClashes = false;
  const repeatedPhrasesSet = new Set<string>();

  for (const past of pastMessages) {
    const cleanPast = normalizeText(past.text);
    if (!cleanPast) continue;

    if (cleanPast === cleanCandidate) {
      return {
        score: 0,
        isUnique: false,
        maxSimilarity: 1,
        closestMatchId: past.id,
        closestMatchPreview: past.text.slice(0, 80),
        repeatedPhrases: [candidate.slice(0, 60)],
        openingClashes: true,
      };
    }

    const pastTokens = tokenize(past.text);
    const pastContent = contentTokens(past.text);
    const pastBigrams = extractNGrams(pastTokens, 2);
    const pastTrigrams = extractNGrams(pastTokens, 3);
    const pastOpening = getOpeningSignature(past.text, 3);

    const bigramSim = jaccardSimilarity(candBigrams, pastBigrams);
    const trigramSim = jaccardSimilarity(candTrigrams, pastTrigrams);
    const cosineSim = cosineSimilarity(candContent, pastContent);

    const sameOpening =
      candOpening.length >= 6 && pastOpening.length >= 6 && candOpening === pastOpening;
    if (sameOpening) {
      openingClashes = true;
    }

    // Track repeated 3+ word phrases so we can show or ban them on retries
    for (const trigram of candTrigrams) {
      if (pastTrigrams.has(trigram) && trigram.split(' ').length >= 3) {
        repeatedPhrasesSet.add(trigram);
      }
    }

    const combined = Math.min(
      1,
      cosineSim * 0.45 + bigramSim * 0.30 + trigramSim * 0.25 + (sameOpening ? 0.14 : 0)
    );

    if (combined > maxSimilarity) {
      maxSimilarity = combined;
      closestMatchId = past.id;
      closestMatchPreview = past.text.length > 84 ? `${past.text.slice(0, 81)}...` : past.text;
    }
  }

  const repeatedPhrases = Array.from(repeatedPhrasesSet).slice(0, 4);
  const phrasePenalty = Math.min(0.18, repeatedPhrases.length * 0.045);
  const effectiveSim = Math.min(1, maxSimilarity + phrasePenalty);
  const score = Math.max(0, Math.min(100, Math.round((1 - effectiveSim) * 100)));

  return {
    score,
    isUnique: score >= threshold && !openingClashes,
    maxSimilarity: Number(effectiveSim.toFixed(3)),
    closestMatchId,
    closestMatchPreview,
    repeatedPhrases,
    openingClashes,
  };
}

export function extractRecentOpenings(history: HistoryEntry[], limit = 8): string[] {
  const seen = new Set<string>();
  const openings: string[] = [];
  for (const entry of history) {
    const opening = getOpeningSignature(entry.text, 3);
    if (opening && !seen.has(opening)) {
      seen.add(opening);
      openings.push(opening);
      if (openings.length >= limit) break;
    }
  }
  return openings;
}

export function computeHistoryDiversityStats(history: HistoryEntry[]): {
  totalMessages: number;
  sentCount: number;
  averageUniqueness: number;
  uniqueOpeningsRatio: number;
  topRepeatedWords: string[];
} {
  if (history.length === 0) {
    return {
      totalMessages: 0,
      sentCount: 0,
      averageUniqueness: 100,
      uniqueOpeningsRatio: 100,
      topRepeatedWords: [],
    };
  }

  const sentCount = history.filter((h) => Boolean(h.sentAt)).length;
  const avgScore = Math.round(
    history.reduce((sum, h) => sum + h.uniquenessScore, 0) / history.length
  );

  const openings = new Set(history.map((h) => getOpeningSignature(h.text, 2)).filter(Boolean));
  const uniqueOpeningsRatio = Math.round((openings.size / history.length) * 100);

  const wordFreq = new Map<string, number>();
  for (const entry of history) {
    const uniqueInMsg = new Set(contentTokens(entry.text));
    for (const w of uniqueInMsg) {
      if (w.length >= 4) {
        wordFreq.set(w, (wordFreq.get(w) ?? 0) + 1);
      }
    }
  }

  const topRepeatedWords = Array.from(wordFreq.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word]) => word);

  return {
    totalMessages: history.length,
    sentCount,
    averageUniqueness: avgScore,
    uniqueOpeningsRatio,
    topRepeatedWords,
  };
}
