import type {
  GenerationRequest,
  HistoryEntry,
  LengthId,
  OccasionId,
  OccasionMeta,
  ToneId,
  ToneMeta,
  VaultCategory,
  VaultItem,
  WifeProfile,
} from '../types';
import { extractRecentOpenings } from './uniqueness';

export const OCCASIONS: OccasionMeta[] = [
  {
    id: 'good_morning',
    label: 'Good Morning',
    shortLabel: 'Morning',
    description: 'Start her day with warmth before the rush begins',
    icon: 'sunny-outline',
    accent: '#D97736',
    defaultTone: 'warm',
  },
  {
    id: 'thinking_of_you',
    label: 'Thinking of You',
    shortLabel: 'Midday',
    description: 'An unexpected little pause in the middle of the day',
    icon: 'sparkles-outline',
    accent: '#B84A5E',
    defaultTone: 'warm',
  },
  {
    id: 'romantic',
    label: 'Romantic',
    shortLabel: 'Romantic',
    description: 'Sincere, heartfelt devotion without sounding cliché',
    icon: 'heart-outline',
    accent: '#9E324B',
    defaultTone: 'poetic',
  },
  {
    id: 'funny',
    label: 'Make Her Laugh',
    shortLabel: 'Funny',
    description: 'Lighthearted banter, teasing, or an inside-joke nod',
    icon: 'happy-outline',
    accent: '#C47B2B',
    defaultTone: 'playful',
  },
  {
    id: 'flirty',
    label: 'Flirty',
    shortLabel: 'Flirty',
    description: 'Charming, confident, and a little bit mischievous',
    icon: 'flame-outline',
    accent: '#C0443E',
    defaultTone: 'cheeky',
  },
  {
    id: 'support',
    label: 'Support & Hype',
    shortLabel: 'Support',
    description: 'Steady encouragement when she has a big or tiring day',
    icon: 'shield-checkmark-outline',
    accent: '#3F7D6A',
    defaultTone: 'grounded',
  },
  {
    id: 'date_night',
    label: 'Date Night',
    shortLabel: 'Date Night',
    description: 'Build anticipation for tonight or the weekend ahead',
    icon: 'wine-outline',
    accent: '#7A4367',
    defaultTone: 'passionate',
  },
  {
    id: 'apology',
    label: 'Olive Branch',
    shortLabel: 'Apology',
    description: 'Humble, accountable, and genuinely loving repair',
    icon: 'leaf-outline',
    accent: '#547362',
    defaultTone: 'grounded',
  },
];

export const TONES: ToneMeta[] = [
  { id: 'warm', label: 'Warm', description: 'Affectionate, easygoing, and deeply genuine' },
  { id: 'playful', label: 'Playful', description: 'Witty, breezy, with a knowing smile' },
  { id: 'poetic', label: 'Poetic', description: 'Evocative imagery, tender and memorable' },
  { id: 'cheeky', label: 'Cheeky', description: 'Confident, teasing, and spark-filled' },
  { id: 'grounded', label: 'Grounded', description: 'Steady, specific, zero fluff' },
  { id: 'passionate', label: 'Passionate', description: 'Magnetic, admiring, and deeply devoted' },
];

export const LENGTH_OPTIONS: Array<{ id: LengthId; label: string; guide: string }> = [
  { id: 'short', label: 'Quick', guide: '1 crisp sentence (12-22 words)' },
  { id: 'medium', label: 'Sweet', guide: '2 natural sentences (25-48 words)' },
  { id: 'expressive', label: 'Letter-ish', guide: '3-4 thoughtful sentences (55-90 words)' },
];

export const VAULT_CATEGORY_LABELS: Record<
  VaultCategory,
  { label: string; singular: string; placeholder: string; icon: string }
> = {
  pet_name: {
    label: 'Pet Names',
    singular: 'Pet Name',
    placeholder: 'e.g., lovebug, babe, gorgeous',
    icon: 'heart-circle-outline',
  },
  inside_joke: {
    label: 'Inside Jokes',
    singular: 'Inside Joke',
    placeholder: 'e.g., the Costco rotisserie chicken heist of 2023',
    icon: 'chatbubbles-outline',
  },
  memory: {
    label: 'Shared Memories',
    singular: 'Memory',
    placeholder: 'e.g., getting caught in the rain in Lisbon',
    icon: 'images-outline',
  },
  favorite: {
    label: 'Her Favorites',
    singular: 'Favorite',
    placeholder: 'e.g., iced oat cortados and spicy Thai basil noodles',
    icon: 'cafe-outline',
  },
  quirk: {
    label: 'Little Things I Love',
    singular: 'Detail',
    placeholder: 'e.g., how she scrunches her nose when reading',
    icon: 'star-outline',
  },
  milestone: {
    label: 'Milestones',
    singular: 'Milestone',
    placeholder: 'e.g., our October coastal wedding anniversary',
    icon: 'calendar-outline',
  },
};

export interface CreativeAngle {
  id: string;
  label: string;
  directive: string;
}

export const CREATIVE_ANGLES: CreativeAngle[] = [
  {
    id: 'tiny_detail',
    label: 'Tiny Detail Spotlight',
    directive: 'Zoom in on one small, specific thing you appreciate or picture about her right now.',
  },
  {
    id: 'mini_daydream',
    label: 'Mini Daydream',
    directive: 'Paint a brief, vivid picture of a moment later today or this weekend together.',
  },
  {
    id: 'unexpected_gratitude',
    label: 'Quiet Gratitude',
    directive: 'Express appreciation for how she makes ordinary life feel noticeably better.',
  },
  {
    id: 'playful_wager',
    label: 'Playful Challenge',
    directive: 'Frame the note with a light, charming tease or playful mini-plan.',
  },
  {
    id: 'mid_thought',
    label: 'Mid-Thought Text',
    directive: 'Sound like you paused mid-day because a real thought of her just popped into your head.',
  },
  {
    id: 'sensory_snapshot',
    label: 'Sensory Moment',
    directive: 'Anchor the message in something concrete—coffee, weather, music, a smile, or coming home.',
  },
  {
    id: 'unspoken_admiration',
    label: 'Quiet Admiration',
    directive: 'Compliment her character, energy, or humor—not just generic appearance.',
  },
  {
    id: 'time_travel',
    label: 'Then & Now',
    directive: 'Gently connect who you fell for with how much you love who she is today.',
  },
];

/**
 * Selects fresh, least-recently-used vault items so the AI weaves different personal details each time.
 */
export function selectFreshVaultItems(
  vault: VaultItem[],
  pinnedIds: string[] = [],
  maxItems = 2
): VaultItem[] {
  if (vault.length === 0) return [];

  const pinned = vault.filter((item) => pinnedIds.includes(item.id));
  const remaining = vault.filter((item) => !pinnedIds.includes(item.id));

  // Prioritize pet names as optional seasoning plus 1-2 fresh story/detail items
  const sortFresh = (items: VaultItem[]) =>
    [...items].sort((a, b) => {
      if (a.useCount !== b.useCount) return a.useCount - b.useCount;
      const timeA = a.lastUsedAt ? new Date(a.lastUsedAt).getTime() : 0;
      const timeB = b.lastUsedAt ? new Date(b.lastUsedAt).getTime() : 0;
      if (timeA !== timeB) return timeA - timeB;
      return Math.random() - 0.5;
    });

  const selected: VaultItem[] = [...pinned];
  const storyCandidates = sortFresh(remaining.filter((i) => i.category !== 'pet_name'));
  const petNameCandidates = sortFresh(remaining.filter((i) => i.category === 'pet_name'));

  // Add at most 1 pet name if none pinned and available
  const hasPinnedPetName = selected.some((i) => i.category === 'pet_name');
  if (!hasPinnedPetName && petNameCandidates.length > 0 && Math.random() < 0.7) {
    selected.push(petNameCandidates[0]);
  }

  for (const item of storyCandidates) {
    if (selected.length >= maxItems + (hasPinnedPetName ? 0 : 1)) break;
    selected.push(item);
  }

  return selected.slice(0, Math.max(maxItems, pinned.length));
}

export function pickCreativeAngle(excludeIds: string[] = []): CreativeAngle {
  const pool = CREATIVE_ANGLES.filter((a) => !excludeIds.includes(a.id));
  const candidates = pool.length > 0 ? pool : CREATIVE_ANGLES;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function getOccasionMeta(id: OccasionId): OccasionMeta {
  return OCCASIONS.find((o) => o.id === id) ?? OCCASIONS[0];
}

export function getToneMeta(id: ToneId): ToneMeta {
  return TONES.find((t) => t.id === id) ?? TONES[0];
}

export function buildOnDevicePrompt(params: {
  profile: WifeProfile;
  request: GenerationRequest;
  selectedVault: VaultItem[];
  importantDates?: import('../types').ImportantDate[];
  history: HistoryEntry[];
  angle: CreativeAngle;
  retryFeedback?: string;
}): { systemPrompt: string; userPrompt: string } {
  const {
    profile,
    request,
    selectedVault,
    importantDates = [],
    history,
    angle,
    retryFeedback,
  } = params;
  const occasion = getOccasionMeta(request.occasion);
  const tone = getToneMeta(request.tone);
  const lengthSpec =
    LENGTH_OPTIONS.find((l) => l.id === request.length) ?? LENGTH_OPTIONS[1];

  const systemPrompt = [
    'You are a thoughtful husband texting his wife directly from his phone.',
    'Write ONE original, natural SMS message that sounds authentically human—never like a Hallmark card, AI assistant, or generic quote.',
    'Rules:',
    '- Output ONLY the exact text message to send. No quotation marks, no preamble, no labels, no alternatives.',
    `- Length: ${lengthSpec.guide}.`,
    profile.emojisEnabled
      ? '- Emojis: Optional, at most 1 tasteful emoji if it feels natural.'
      : '- Emojis: Do NOT use any emojis.',
    '- Never use clichés like "you complete me", "my better half", "words cannot describe", or "just wanted to say".',
    '- Make the opening words fresh and conversational.',
  ].join('\n');

  const wifeName = profile.wifeName.trim() || 'my wife';
  const vaultLines = selectedVault.map(
    (v) => `- ${VAULT_CATEGORY_LABELS[v.category].singular}: ${v.text}`
  );

  const recentExamples = history
    .slice(0, 6)
    .map((h) => `- "${h.text.replace(/\s+/g, ' ').slice(0, 110)}"`);
  const recentOpenings = extractRecentOpenings(history, 6);

  const userLines: string[] = [
    `Recipient: ${wifeName}`,
    `Occasion: ${occasion.label} (${occasion.description})`,
    `Tone: ${tone.label} (${tone.description})`,
    `Creative angle: ${angle.directive}`,
  ];

  if (request.contextNote?.trim()) {
    userLines.push(`Happening right now / extra context: ${request.contextNote.trim()}`);
  }

  if (request.photoMemory) {
    const photo = request.photoMemory;
    const takenLabel = photo.takenAt
      ? new Date(photo.takenAt).toLocaleDateString(undefined, {
          month: 'long',
          year: 'numeric',
        })
      : '';
    userLines.push(
      'Photo memory of her found on your phone (weave specific visual details from this photo naturally, as if you just came across it and smiled):',
      `- What is in the photo: ${photo.sceneSummary}`,
      photo.sceneLabels.length > 0
        ? `- Visual elements: ${photo.sceneLabels.join(', ')}`
        : '',
      `- Mood: ${photo.mood}`,
      `- Album / timing: ${photo.albumTitle}${takenLabel ? ` (${takenLabel})` : ''}`
    );
  }

  if (vaultLines.length > 0) {
    userLines.push(
      'Weave at least one of these personal details naturally (do not force all of them):',
      ...vaultLines
    );
  }

  if (importantDates.length > 0) {
    const dateLines = importantDates
      .slice(0, 3)
      .map((d) => `- ${d.label} (${d.date})${d.note ? `: ${d.note}` : ''}`);
    userLines.push(
      'Important dates in your relationship (reference only if natural for this message):',
      ...dateLines
    );
  }

  if (profile.yourSignOff.trim()) {
    userLines.push(`Optional subtle sign-off style (only if natural): ${profile.yourSignOff.trim()}`);
  }

  if (recentOpenings.length > 0) {
    userLines.push(`Do NOT start with any of these recent openings: ${recentOpenings.join(' | ')}`);
  }

  if (recentExamples.length > 0) {
    userLines.push('Recent texts already sent (must be completely fresh in wording and idea):', ...recentExamples);
  }

  if (retryFeedback) {
    userLines.push(`Important adjustment: ${retryFeedback}`);
  }

  userLines.push('Write the single unique text message now:');

  return {
    systemPrompt,
    userPrompt: userLines.filter(Boolean).join('\n'),
  };
}
