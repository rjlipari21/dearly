import type {
  GenerationRequest,
  LengthId,
  OccasionId,
  ToneId,
  VaultItem,
  WifeProfile,
} from '../types';
import { evaluateUniqueness, type PastReference } from './uniqueness';

interface Slots {
  name: string;
  pet: string;
  detail: string;
  joke: string;
  memory: string;
  favorite: string;
  quirk: string;
  context: string;
  emoji: (e: string) => string;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function cleanPhrase(raw: string): string {
  return raw.trim().replace(/[.!?]+$/, '');
}

function buildSlots(
  profile: WifeProfile,
  vault: VaultItem[],
  contextNote?: string
): Slots {
  const name = profile.wifeName.trim() || 'love';
  const petItem = vault.find((v) => v.category === 'pet_name');
  const jokeItem = vault.find((v) => v.category === 'inside_joke');
  const memoryItem = vault.find((v) => v.category === 'memory');
  const favoriteItem = vault.find((v) => v.category === 'favorite');
  const quirkItem = vault.find((v) => v.category === 'quirk');
  const anyDetail = vault.find((v) => v.category !== 'pet_name');

  return {
    name,
    pet: petItem ? cleanPhrase(petItem.text) : name,
    detail: anyDetail ? cleanPhrase(anyDetail.text) : '',
    joke: jokeItem ? cleanPhrase(jokeItem.text) : '',
    memory: memoryItem ? cleanPhrase(memoryItem.text) : '',
    favorite: favoriteItem ? cleanPhrase(favoriteItem.text) : '',
    quirk: quirkItem ? cleanPhrase(quirkItem.text) : '',
    context: contextNote ? cleanPhrase(contextNote) : '',
    emoji: (e: string) => (profile.emojisEnabled ? ` ${e}` : ''),
  };
}

function generateCandidates(
  occasion: OccasionId,
  tone: ToneId,
  length: LengthId,
  s: Slots
): string[] {
  const openings: Record<OccasionId, string[]> = {
    good_morning: [
      `Woke up grinning like an idiot thinking about you, ${s.pet}.`,
      `Morning, ${s.name}—today already has an unfair advantage because I'm married to you.`,
      `Coffee's brewing and my first real thought of the day is still you.`,
      `Hey ${s.pet}, hope your morning starts gentle and your coffee hits just right.`,
      `Before the day gets loud, I wanted to sneak into your phone and say I adore you.`,
      `Early check-in, ${s.name}: still wildly grateful I get to do ordinary mornings with you.`,
      `Rise and shine, ${s.pet}—I'm already counting down to seeing your face later.`,
      `Quick sunrise reminder that you're the best part of every single day on my calendar.`,
    ],
    thinking_of_you: [
      `Random midday interruption: you just crossed my mind and completely upgraded my afternoon.`,
      `Paused what I was doing for ten seconds just to appreciate how lucky I am to be yours, ${s.pet}.`,
      `No agenda here, ${s.name}—just missing your laugh a little extra right now.`,
      `Somewhere between emails I realized I'd much rather be sitting across from you.`,
      `Tiny update from my corner of the day: still absurdly crazy about you.`,
      `Hey ${s.pet}, if your afternoon feels long, consider this a pocket-sized hug.`,
      `Just saw something that reminded me of you and immediately smiled at my screen.`,
      `Quick pulse check on my favorite human—how's your day treating you so far?`,
    ],
    romantic: [
      `I don't think you realize how effortlessly you turn ordinary days into my favorite memories, ${s.name}.`,
      `Even after all this time, hearing your keys at the door still feels like home walking in.`,
      `If I had to pick my favorite chapter of life, it's honestly just any Tuesday spent next to you, ${s.pet}.`,
      `Every version of my future only makes sense because you're standing right beside me in it.`,
      `Loving you is the easiest, truest thing I've ever done—and somehow it keeps getting deeper.`,
      `You have this quiet way of making the whole room warmer the second you walk in, ${s.name}.`,
      `Not even trying to be poetic—I just genuinely can't believe I got to marry my favorite soul.`,
      `Out of every choice I've ever made, choosing you every morning is still my proudest one.`,
    ],
    funny: [
      `Official status report, ${s.pet}: I am functioning at roughly 40% until we reunite.`,
      `Hey ${s.name}, quick legal question—does being this cute violate any local ordinances?`,
      `I was going to send something deeply profound, then got distracted remembering how funny you are.`,
      `Just a heads up: I'm bringing elite husband energy tonight, so prepare to be mildly impressed.`,
      `Breaking news from my desk: my wife remains undefeated in both charm and stealing my hoodies.`,
      `I tried being serious for five minutes today and honestly it just reminded me I miss your banter.`,
      `Reminder that you married me on purpose, which makes you both brave and blessed with great taste.`,
      `If anyone asks why I'm smiling at my phone, I'm blaming you completely, ${s.pet}.`,
    ],
    flirty: [
      `Fair warning, ${s.pet}—I've been thinking about you all afternoon and not entirely innocently.`,
      `Can we fast-forward through the rest of today so I can steal you for myself tonight?`,
      `Still not over how unfairly gorgeous you looked earlier, ${s.name}.`,
      `Quick question: how much trouble am I in if I say I can't stop picturing kissing you later?`,
      `You're seriously distracting me from getting anything done today, and I don't even want to fix it.`,
      `Save a little energy for tonight, ${s.pet}—I've got plans that definitely don't involve folding laundry.`,
      `Just remembering the way you smile when you're up to something, and yeah, I'm hooked all over again.`,
      `Consider this your official notice that you're getting pulled into a very long kiss the second I see you.`,
    ],
    support: [
      `Hey ${s.name}, just sending steady backup from afar—you've handled harder days than this with grace.`,
      `Take a slow breath when you read this, ${s.pet}. Whatever today throws at you, you don't carry it alone.`,
      `I'm so proud of how hard you show up, even when nobody sees half the effort you put in.`,
      `Zero pressure to reply—just wanted you to know I'm in your corner cheering louder than anyone.`,
      `If today feels heavy, drop the armor the minute you get home; I've got dinner and your peace covered.`,
      `Reminder from your biggest fan: you're sharper, stronger, and kinder than whatever is stressing you out.`,
      `Rooting for you hard today, ${s.pet}. One step at a time, and tonight we exhale together.`,
      `You don't have to be unstoppable every hour—just be you, and let me take care of the rest tonight.`,
    ],
    date_night: [
      `Don't make plans for your evening brain, ${s.pet}—I want you all to myself tonight.`,
      `I'm officially declaring tonight a no-chores, phones-down, just-us kind of evening, ${s.name}.`,
      `Already looking forward to stealing a quiet table with you and pretending we have nowhere else to be.`,
      `Pick your favorite vibe for tonight—dressed up or cozy—because I just want uninterrupted time with you.`,
      `Counting the hours until I get to pour us something good and hear every detail of your week.`,
      `Date night preview: good food, zero rush, and me shamelessly staring at you across the table.`,
      `Let's sneak away from the usual routine tonight, ${s.pet}—you deserve an evening built just around you.`,
      `Tonight's itinerary is simple: you, me, and nowhere we have to hurry off to.`,
    ],
    apology: [
      `Hey ${s.name}, I've been sitting with earlier and I hate how I handled that. You deserve my patience, not my frustration.`,
      `I'm really sorry about earlier, ${s.pet}. No excuses from me—I want to make it right and listen better.`,
      `You mean way too much to me to let my stubbornness get between us. I'm sorry, and I love you.`,
      `Taking full ownership of my part earlier, ${s.name}. Thank you for loving me even when I'm still learning.`,
      `I messed up my tone earlier and I'm genuinely sorry. You're my teammate, never my opponent.`,
      `Can I offer a real apology and a fresh start tonight, ${s.pet}? I hate seeing you hurt because of me.`,
      `I've been thinking about what you said, and you were right. I'm sorry I didn't slow down and hear you first.`,
      `Sending an olive branch with zero pride attached: I'm sorry, I cherish you, and I want to do better tonight.`,
    ],
  };

  const personalWeaves: string[] = [];
  if (s.context) {
    personalWeaves.push(
      `Especially with ${s.context} on your mind today, I just wanted you to feel how loved you are.`,
      `Thinking of ${s.context}—and honestly just admiring how you handle everything.`,
      `With ${s.context} going on, I'm already plotting a sweet reward for you later.`
    );
  }
  if (s.quirk) {
    personalWeaves.push(
      `I was literally just picturing ${s.quirk} and smiling to myself.`,
      `Still my favorite thing in the world: ${s.quirk}.`
    );
  }
  if (s.memory) {
    personalWeaves.push(
      `Out of nowhere I thought about ${s.memory}, and it still gives me butterflies.`,
      `Tell me how we somehow topped ${s.memory} and still have so many good nights ahead.`
    );
  }
  if (s.joke) {
    personalWeaves.push(
      `Also, don't think I forgot about ${s.joke}—still undefeated comedy.`,
      `Still laughing a little about ${s.joke} whenever I need a mood boost.`
    );
  }
  if (s.favorite) {
    personalWeaves.push(
      `Say the word and I'll surprise you with ${s.favorite} tonight.`,
      `Might have to track down ${s.favorite} for you soon—just because.`
    );
  }

  const toneClosers: Record<ToneId, string[]> = {
    warm: [
      `Love you more than I ever quite manage to put into words.${s.emoji('🤍')}`,
      `Can't wait to wrap my arms around you later.${s.emoji('✨')}`,
      `Hope the rest of your day is as kind as you are.${s.emoji('☀️')}`,
    ],
    playful: [
      `Don't smile too hard at your phone or people will get suspicious.${s.emoji('😏')}`,
      `Text me back when you're free, superstar.${s.emoji('😉')}`,
      `Saving the good hugs for when I see you.${s.emoji('💛')}`,
    ],
    poetic: [
      `You are still my favorite quiet miracle in a noisy world.${s.emoji('🌙')}`,
      `Every ordinary hour feels golden when it leads back to you.${s.emoji('✨')}`,
      `Home was never a place for me—it's always been your voice.${s.emoji('🤍')}`,
    ],
    cheeky: [
      `Consider yourself warned for tonight.${s.emoji('🔥')}`,
      `Try to focus after reading that—good luck.${s.emoji('😘')}`,
      `I'll collect my kiss in person later.${s.emoji('😉')}`,
    ],
    grounded: [
      `Always in your corner, today and every day.`,
      `No need to reply right away—just wanted you to have this in your pocket.`,
      `I've got you, always.`,
    ],
    passionate: [
      `Still completely, unapologetically head over heels for you.${s.emoji('❤️')}`,
      `You have my whole heart—still, always, completely.${s.emoji('❤️')}`,
      `Counting every minute until you're right here in my arms.${s.emoji('🔥')}`,
    ],
  };

  const baseOpenings = openings[occasion] ?? openings.thinking_of_you;
  const closers = toneClosers[tone] ?? toneClosers.warm;

  const results: string[] = [];

  for (const opener of baseOpenings) {
    if (length === 'short') {
      if (personalWeaves.length > 0 && Math.random() < 0.5) {
        results.push(`${opener} ${pickRandom(personalWeaves)}`);
      } else {
        results.push(opener);
      }
    } else if (length === 'medium') {
      const middle = personalWeaves.length > 0 ? pickRandom(personalWeaves) : pickRandom(closers);
      results.push(`${opener} ${middle}`);
    } else {
      const middle =
        personalWeaves.length > 0
          ? pickRandom(personalWeaves)
          : `It's wild how much brighter the simplest days feel just knowing we're on the same team.`;
      const closer = pickRandom(closers);
      results.push(`${opener} ${middle} ${closer}`);
    }
  }

  return results;
}

function buildPhotoWeaves(
  profile: WifeProfile,
  photoSummary: string,
  albumTitle: string
): string[] {
  const cleaned = cleanPhrase(photoSummary);
  const lowerStart =
    cleaned.length > 1 ? cleaned.charAt(0).toLowerCase() + cleaned.slice(1) : cleaned;
  const name = profile.wifeName.trim() || 'love';
  const albumBit =
    albumTitle && !albumTitle.toLowerCase().includes('all recent')
      ? ` in our ${albumTitle} photos`
      : ' on my phone';

  return [
    `Just scrolled past that photo of you${albumBit}—${lowerStart}—and couldn't stop smiling, ${name}.`,
    `Still thinking about that photo of you: ${lowerStart}. Honestly one of my all-time favorites.`,
    `Came across that shot of you${albumBit} (${lowerStart}) and immediately missed you a little extra.`,
    `That photo of you—${lowerStart}—stopped me mid-scroll today. You really make every moment better.`,
  ];
}

/**
 * Generates a natural, personalized offline message and selects the highest-uniqueness candidate
 * against past history. Used automatically when hardware AI (Apple Intelligence / Gemini Nano)
 * isn't available (e.g., web preview, simulators, Expo Go, or older phones).
 */
export function generateLocalFallbackText(params: {
  profile: WifeProfile;
  request: GenerationRequest;
  selectedVault: VaultItem[];
  pastReferences: PastReference[];
}): string {
  const { profile, request, selectedVault, pastReferences } = params;
  const slots = buildSlots(profile, selectedVault, request.contextNote);
  let candidates = generateCandidates(request.occasion, request.tone, request.length, slots);

  if (request.photoMemory?.sceneSummary) {
    const photoLeads = buildPhotoWeaves(
      profile,
      request.photoMemory.sceneSummary,
      request.photoMemory.albumTitle
    );
    const closer = profile.emojisEnabled ? ' 🤍' : '';
    const photoCandidates = photoLeads.map((lead) =>
      request.length === 'short'
        ? lead
        : `${lead} ${
            slots.context
              ? `Especially with ${slots.context} today, I'm so glad I get to do life with you.${closer}`
              : `Can't wait to make a hundred more moments like that with you.${closer}`
          }`
    );
    candidates = [...photoCandidates, ...candidates];
  }

  // Score every candidate against history and pick from the top novel options
  const scored = candidates
    .map((text) => ({
      text,
      report: evaluateUniqueness(text, pastReferences),
    }))
    .sort((a, b) => b.report.score - a.report.score);

  const topPool = scored.slice(0, Math.min(3, scored.length));
  const picked = topPool[Math.floor(Math.random() * topPool.length)];
  return picked?.text ?? candidates[0];
}
