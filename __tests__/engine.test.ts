import { describe, expect, it, vi } from 'vitest';
import { generateUniqueWifeText, sanitizeGeneratedText } from '../src/engine/generator';
import {
  buildOnDevicePrompt,
  CREATIVE_ANGLES,
  selectFreshVaultItems,
} from '../src/engine/promptBuilder';
import {
  computeHistoryDiversityStats,
  evaluateUniqueness,
  extractRecentOpenings,
} from '../src/engine/uniqueness';
import { DEFAULT_PROFILE, DEFAULT_VAULT } from '../src/services/storage';
import type { HistoryEntry, VaultItem } from '../src/types';

describe('uniqueness engine', () => {
  it('scores a brand new message 100% when history is empty', () => {
    const report = evaluateUniqueness('Thinking about your laugh during my coffee break.', []);
    expect(report.score).toBe(100);
    expect(report.isUnique).toBe(true);
    expect(report.openingClashes).toBe(false);
  });

  it('rejects exact duplicates with 0% score', () => {
    const msg = 'Morning Hannah, still wildly grateful I get to do ordinary mornings with you.';
    const report = evaluateUniqueness(msg, [{ id: '1', text: msg }]);
    expect(report.score).toBe(0);
    expect(report.isUnique).toBe(false);
    expect(report.openingClashes).toBe(true);
  });

  it('flags opening-phrase collisions even when the ending changes', () => {
    const past = [
      { id: '1', text: 'Good morning my love, hope your Tuesday goes smoothly!' },
    ];
    const candidate = 'Good morning my love, thinking of our coffee spot right now.';
    const report = evaluateUniqueness(candidate, past);
    expect(report.openingClashes).toBe(true);
    expect(report.isUnique).toBe(false);
  });

  it('accepts genuinely distinct phrasing on the same occasion', () => {
    const past = [
      { id: '1', text: 'Woke up grinning thinking about our Sunday road trip.' },
      { id: '2', text: 'Coffee is brewing and you are already my favorite thought today.' },
    ];
    const candidate =
      'Before meetings take over, just picturing your cozy hoodie thief move and smiling.';
    const report = evaluateUniqueness(candidate, past);
    expect(report.isUnique).toBe(true);
    expect(report.score).toBeGreaterThanOrEqual(80);
  });

  it('extracts recent openings and calculates diversity stats accurately', () => {
    const history: HistoryEntry[] = [
      {
        id: 'h1',
        text: 'Woke up grinning about you.',
        occasion: 'good_morning',
        tone: 'warm',
        length: 'short',
        engine: 'apple-intelligence',
        uniquenessScore: 96,
        usedVaultIds: [],
        createdAt: new Date().toISOString(),
        sentAt: new Date().toISOString(),
        isFavorite: false,
      },
      {
        id: 'h2',
        text: 'Paused mid-day because I missed your laugh.',
        occasion: 'thinking_of_you',
        tone: 'playful',
        length: 'short',
        engine: 'gemini-nano',
        uniquenessScore: 92,
        usedVaultIds: [],
        createdAt: new Date().toISOString(),
        isFavorite: true,
      },
    ];
    expect(extractRecentOpenings(history)).toEqual(['woke up grinning', 'paused mid day']);
    const stats = computeHistoryDiversityStats(history);
    expect(stats.totalMessages).toBe(2);
    expect(stats.sentCount).toBe(1);
    expect(stats.averageUniqueness).toBe(94);
    expect(stats.uniqueOpeningsRatio).toBe(100);
  });
});

describe('promptBuilder & vault rotation', () => {
  it('prefers least-recently-used vault items and respects pinned items', () => {
    const vault: VaultItem[] = [
      { id: 'v1', category: 'memory', text: 'Old trip', createdAt: '2026-01-01', useCount: 5 },
      { id: 'v2', category: 'inside_joke', text: 'Fresh joke', createdAt: '2026-01-02', useCount: 0 },
      { id: 'v3', category: 'favorite', text: 'Ramen spot', createdAt: '2026-01-03', useCount: 1 },
    ];
    const picked = selectFreshVaultItems(vault, ['v1'], 2);
    expect(picked[0].id).toBe('v1');
    expect(picked.some((p) => p.id === 'v2')).toBe(true);
  });

  it('builds compact on-device prompts injecting vault items and anti-repeat rules', () => {
    const { systemPrompt, userPrompt } = buildOnDevicePrompt({
      profile: { ...DEFAULT_PROFILE, wifeName: 'Clara', emojisEnabled: false },
      request: {
        occasion: 'romantic',
        tone: 'poetic',
        length: 'medium',
        contextNote: 'rainy Thursday',
      },
      selectedVault: [DEFAULT_VAULT[3]],
      history: [
        {
          id: 'old1',
          text: 'You light up my whole afternoon.',
          occasion: 'thinking_of_you',
          tone: 'warm',
          length: 'short',
          engine: 'apple-intelligence',
          uniquenessScore: 100,
          usedVaultIds: [],
          createdAt: new Date().toISOString(),
          isFavorite: false,
        },
      ],
      angle: CREATIVE_ANGLES[0],
    });

    expect(systemPrompt).toContain('Do NOT use any emojis');
    expect(userPrompt).toContain('Recipient: Clara');
    expect(userPrompt).toContain('rainy Thursday');
    expect(userPrompt).toContain('You light up my whole afternoon.');
    expect(userPrompt).toContain(DEFAULT_VAULT[3].text);
  });
});

describe('generator orchestrator', () => {
  it('strips LLM conversational preambles and surrounding quotes', () => {
    expect(
      sanitizeGeneratedText('Here is a unique text message for Hannah: "Still smiling about your laugh."')
    ).toBe('Still smiling about your laugh.');
  });

  it('retries native on-device AI when first output duplicates history', async () => {
    const pastText = 'Morning Hannah, hope your coffee hits right and your day flies by.';
    const generateNative = vi
      .fn()
      .mockResolvedValueOnce({
        text: `"${pastText}"`,
        engine: 'apple-intelligence' as const,
        latencyMs: 120,
      })
      .mockResolvedValueOnce({
        text: 'Quick sunrise note: still cannot get over how lucky I am to wake up beside you.',
        engine: 'apple-intelligence' as const,
        latencyMs: 135,
      });

    const draft = await generateUniqueWifeText(
      {
        profile: DEFAULT_PROFILE,
        vault: DEFAULT_VAULT,
        history: [
          {
            id: 'h-prev',
            text: pastText,
            occasion: 'good_morning',
            tone: 'warm',
            length: 'short',
            engine: 'apple-intelligence',
            uniquenessScore: 100,
            usedVaultIds: [],
            createdAt: new Date().toISOString(),
            isFavorite: false,
          },
        ],
        request: {
          occasion: 'good_morning',
          tone: 'warm',
          length: 'short',
        },
      },
      {
        getStatus: async () => ({
          available: true,
          engine: 'apple-intelligence',
          engineName: 'Apple Intelligence (On-Device)',
          status: 'available',
          reason: 'Ready',
          supportsDownload: false,
        }),
        generateNative,
      }
    );

    expect(generateNative).toHaveBeenCalledTimes(2);
    expect(draft.attempts).toBe(2);
    expect(draft.engine).toBe('apple-intelligence');
    expect(draft.uniqueness.isUnique).toBe(true);
    expect(draft.text).not.toBe(pastText);
  });

  it('falls back cleanly to the offline local craft engine when hardware AI is unavailable', async () => {
    const draft = await generateUniqueWifeText(
      {
        profile: DEFAULT_PROFILE,
        vault: DEFAULT_VAULT,
        history: [],
        request: {
          occasion: 'funny',
          tone: 'playful',
          length: 'medium',
          contextNote: 'she beat me at Scrabble again',
        },
      },
      {
        getStatus: async () => ({
          available: false,
          engine: 'local-fallback',
          engineName: 'Local Craft Engine',
          status: 'unavailable',
          reason: 'No hardware AI',
          supportsDownload: false,
        }),
      }
    );

    expect(draft.engine).toBe('local-fallback');
    expect(draft.text.length).toBeGreaterThan(20);
    expect(draft.uniqueness.score).toBe(100);
  });

  it('injects analyzed photo memory details into on-device prompt and generated draft', async () => {
    const samplePhoto = {
      id: 'photo_1',
      assetId: 'asset_1',
      uri: 'file:///photo.jpg',
      albumTitle: 'Lisbon Trip',
      takenAt: '2026-09-12T16:20:00.000Z',
      matchConfidence: 93,
      faceCount: 1,
      sceneSummary: 'Smiling over iced coffee at a sunny outdoor cafe table in a cream sweater.',
      sceneLabels: ['Coffee', 'Cafe', 'Sunshine', 'Smile'],
      mood: 'joyful and relaxed',
      analysisEngine: 'gemini-nano-multimodal',
      scannedAt: '2026-12-30T06:00:00.000Z',
      usedCount: 0,
    };

    const { userPrompt } = buildOnDevicePrompt({
      profile: DEFAULT_PROFILE,
      request: {
        occasion: 'thinking_of_you',
        tone: 'warm',
        length: 'medium',
        photoMemory: samplePhoto,
      },
      selectedVault: [],
      history: [],
      angle: CREATIVE_ANGLES[0],
    });

    expect(userPrompt).toContain('Smiling over iced coffee');
    expect(userPrompt).toContain('Coffee, Cafe, Sunshine, Smile');
    expect(userPrompt).toContain('Lisbon Trip');

    const draft = await generateUniqueWifeText(
      {
        profile: DEFAULT_PROFILE,
        vault: DEFAULT_VAULT,
        history: [],
        request: {
          occasion: 'thinking_of_you',
          tone: 'warm',
          length: 'medium',
          photoMemory: samplePhoto,
        },
      },
      {
        getStatus: async () => ({
          available: false,
          engine: 'local-fallback',
          engineName: 'Local Craft Engine',
          status: 'unavailable',
          reason: 'Fallback test',
          supportsDownload: false,
        }),
      }
    );

    expect(draft.photoMemoryId).toBe('photo_1');
    expect(draft.photoMemorySummary).toBe(samplePhoto.sceneSummary);
    expect(draft.angleLabel).toBe('Photo · Lisbon Trip');
    expect(draft.text.toLowerCase()).toContain('iced coffee');
  });
});

describe('online photo album resolvers', () => {
  it('parses Google Photos shared album title and unique photo URLs', async () => {
    const { parseGooglePhotosAlbumHtml, validateOnlineAlbumUrl } = await import(
      '../src/services/cloudAlbums'
    );
    expect(
      validateOnlineAlbumUrl('google_photos', 'https://photos.app.goo.gl/AbCdEf123456').valid
    ).toBe(true);
    expect(
      validateOnlineAlbumUrl('google_photos', 'https://example.com/nope').valid
    ).toBe(false);

    const sampleHtml = `
      <html>
        <head>
          <meta property="og:title" content="Amalfi Coast 2026 - Google Photos" />
        </head>
        <body>
          <script>
            var a = "https://lh3.googleusercontent.com/pw/AP1GczM1234567890abcdefghijklmnopQRSTUVWX";
            var b = "https://lh3.googleusercontent.com/pw/AP1GczM1234567890abcdefghijklmnopQRSTUVWX";
            var c = "https://lh3.googleusercontent.com/pw/AP1GczN9876543210zyxwvutsrqponmlKJIHGFED";
          </script>
        </body>
      </html>
    `;
    const parsed = parseGooglePhotosAlbumHtml(sampleHtml);
    expect(parsed.title).toBe('Amalfi Coast 2026');
    expect(parsed.photos).toHaveLength(2);
    expect(parsed.photos[0].url).toContain('=w1024-h1024');
  });

  it('extracts Apple iCloud Shared Album tokens and validates links', async () => {
    const { extractAppleSharedAlbumToken, validateOnlineAlbumUrl } = await import(
      '../src/services/cloudAlbums'
    );
    expect(
      extractAppleSharedAlbumToken('https://www.icloud.com/sharedalbum/#B0zGqkRUiG98765')
    ).toBe('B0zGqkRUiG98765');
    expect(
      validateOnlineAlbumUrl('apple_photos', 'https://www.icloud.com/sharedalbum/#B0zGqkRUiG98765').valid
    ).toBe(true);
    expect(
      validateOnlineAlbumUrl('apple_photos', 'https://photos.app.goo.gl/wrong').valid
    ).toBe(false);
  });
});
