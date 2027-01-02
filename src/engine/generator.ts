import {
  generateWithDeviceAI,
  getDeviceAIStatus,
  type DeviceAIEngineId,
} from '../../modules/device-ai';
import type {
  GeneratedDraft,
  GenerationRequest,
  HistoryEntry,
  VaultItem,
  WifeProfile,
} from '../types';
import { generateLocalFallbackText } from './localFallback';
import {
  buildOnDevicePrompt,
  pickCreativeAngle,
  selectFreshVaultItems,
} from './promptBuilder';
import { evaluateUniqueness, type PastReference } from './uniqueness';

const UNIQUENESS_THRESHOLD = 72;
const MAX_ATTEMPTS = 3;

export function sanitizeGeneratedText(raw: string): string {
  let cleaned = raw.trim();
  // Strip common LLM conversational wrappers
  cleaned = cleaned.replace(
    /^(here(?:'s| is)(?: a| your)?(?: unique| sweet| fresh)?(?: text)?(?: message)?(?:\s+for\s+[^:\n]+)?:\s*)/i,
    ''
  );
  // Strip surrounding quotation marks if the whole message is wrapped in them
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith('“') && cleaned.endsWith('”')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned.replace(/\n{3,}/g, '\n\n').trim();
}

export interface GeneratorDependencies {
  getStatus?: typeof getDeviceAIStatus;
  generateNative?: typeof generateWithDeviceAI;
}

export async function generateUniqueWifeText(
  params: {
    profile: WifeProfile;
    vault: VaultItem[];
    importantDates?: import('../types').ImportantDate[];
    history: HistoryEntry[];
    request: GenerationRequest;
  },
  deps?: GeneratorDependencies
): Promise<GeneratedDraft> {
  const { profile, vault, importantDates = [], history, request } = params;
  const statusFn = deps?.getStatus ?? getDeviceAIStatus;
  const nativeFn = deps?.generateNative ?? generateWithDeviceAI;

  const status = await statusFn();
  const pastReferences: PastReference[] = [
    ...history.map((h) => ({ id: h.id, text: h.text })),
    ...(request.avoidTexts ?? []).map((text, idx) => ({
      id: `avoid-${idx}`,
      text,
    })),
  ];

  const selectedVault = selectFreshVaultItems(vault, request.pinnedVaultIds ?? [], 2);
  const usedAngles: string[] = [];

  let bestText = '';
  let bestUniqueness = evaluateUniqueness('', pastReferences, UNIQUENESS_THRESHOLD);
  let bestAngleLabel = 'Fresh Take';
  let usedEngine: DeviceAIEngineId = status.available ? status.engine : 'local-fallback';
  let totalLatencyMs = 0;
  let attempts = 0;
  let retryFeedback: string | undefined;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    attempts = attempt;
    const angle = pickCreativeAngle(usedAngles);
    usedAngles.push(angle.id);

    const start = Date.now();
    let candidate = '';

    if (status.available) {
      try {
        const { systemPrompt, userPrompt } = buildOnDevicePrompt({
          profile,
          request,
          selectedVault,
          importantDates,
          history,
          angle,
          retryFeedback,
        });
        const temperature = Math.min(1.2, 0.85 + (attempt - 1) * 0.15);
        const maxTokens =
          request.length === 'short' ? 75 : request.length === 'medium' ? 130 : 210;

        const nativeResult = await nativeFn(systemPrompt, userPrompt, {
          temperature,
          maxTokens,
          topK: 40 + (attempt - 1) * 15,
        });
        candidate = sanitizeGeneratedText(nativeResult.text);
        usedEngine = nativeResult.engine;
        totalLatencyMs += nativeResult.latencyMs;
      } catch {
        // Gracefully fall back if on-device model errors or hits guardrail/quota
        candidate = generateLocalFallbackText({
          profile,
          request,
          selectedVault,
          pastReferences,
        });
        usedEngine = 'local-fallback';
        totalLatencyMs += Date.now() - start;
      }
    } else {
      candidate = generateLocalFallbackText({
        profile,
        request,
        selectedVault,
        pastReferences,
      });
      usedEngine = 'local-fallback';
      totalLatencyMs += Date.now() - start;
    }

    const report = evaluateUniqueness(candidate, pastReferences, UNIQUENESS_THRESHOLD);

    if (!bestText || report.score > bestUniqueness.score) {
      bestText = candidate;
      bestUniqueness = report;
      bestAngleLabel = angle.label;
    }

    if (report.isUnique) {
      break;
    }

    const phrasesHint =
      report.repeatedPhrases.length > 0
        ? `Avoid repeating phrases like "${report.repeatedPhrases.join('", "')}".`
        : 'Take a completely different opening and fresh wording.';
    retryFeedback = `Previous draft was too similar to an earlier text (${report.score}% novel). ${phrasesHint}`;
  }

  const lowerOutput = bestText.toLowerCase();
  const actuallyUsedVault = selectedVault.filter((item) => {
    const phrase = item.text.trim().toLowerCase();
    if (!phrase) return false;
    if (lowerOutput.includes(phrase)) return true;
    const significantWords = phrase
      .split(/\s+/)
      .filter((w) => w.length >= 4);
    if (significantWords.length === 0) return false;
    const matches = significantWords.filter((w) => lowerOutput.includes(w));
    return matches.length >= Math.min(2, significantWords.length);
  });

  return {
    id: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    text: bestText,
    occasion: request.occasion,
    tone: request.tone,
    length: request.length,
    engine: usedEngine,
    latencyMs: Math.max(1, totalLatencyMs),
    attempts,
    angleLabel: request.photoMemory ? `Photo · ${request.photoMemory.albumTitle}` : bestAngleLabel,
    usedVaultItems: actuallyUsedVault,
    photoMemoryId: request.photoMemory?.id,
    photoMemoryUri: request.photoMemory?.uri,
    photoMemorySummary: request.photoMemory?.sceneSummary,
    uniqueness: bestUniqueness,
    createdAt: new Date().toISOString(),
    contextNote: request.contextNote?.trim() || undefined,
  };
}
