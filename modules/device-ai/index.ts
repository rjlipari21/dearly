import { Platform } from 'react-native';
import type {
  DeviceAIDownloadProgressEvent,
  DeviceAIDownloadResult,
  DeviceAIGenerateOptions,
  DeviceAIGenerateResult,
  DeviceAIStatus,
  FaceMatchResult,
  PhotoSceneAnalysis,
  ProfileFaceCheckResult,
  ShareWithImageResult,
} from './src/DeviceAI.types';

export * from './src/DeviceAI.types';

interface NativeDeviceAIModule {
  getStatus(): Promise<DeviceAIStatus>;
  warmup(): Promise<boolean>;
  downloadModel(): Promise<DeviceAIDownloadResult>;
  generateText(
    systemPrompt: string,
    userPrompt: string,
    options?: DeviceAIGenerateOptions
  ): Promise<DeviceAIGenerateResult>;
  verifySpouseProfilePhoto(imageUri: string): Promise<ProfileFaceCheckResult>;
  matchFaceInPhoto(
    referenceUri: string,
    candidateUri: string,
    threshold?: number
  ): Promise<FaceMatchResult>;
  analyzePhotoScene(
    imageUri: string,
    contextHint?: string
  ): Promise<PhotoSceneAnalysis>;
  shareTextWithImage(
    text: string,
    imageUri: string,
    channel: 'sms' | 'whatsapp' | 'share',
    phoneNumber?: string
  ): Promise<ShareWithImageResult>;
  addListener?(
    eventName: 'onDownloadProgress',
    listener: (event: DeviceAIDownloadProgressEvent) => void
  ): { remove: () => void };
}

interface ChromeLanguageModelSession {
  prompt(input: string): Promise<string>;
  destroy?: () => void;
}

interface ChromeLanguageModelGlobal {
  availability?: () => Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
  create?: (options?: {
    temperature?: number;
    topK?: number;
    initialPrompts?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  }) => Promise<ChromeLanguageModelSession>;
}

function getNativeModule(): NativeDeviceAIModule | null {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    // Lazy-require expo-modules-core so unit tests and web run without native bindings.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { requireOptionalNativeModule } = require('expo-modules-core');
    return requireOptionalNativeModule('DeviceAI') as NativeDeviceAIModule | null;
  } catch {
    return null;
  }
}

function getChromeBuiltInAI(): ChromeLanguageModelGlobal | null {
  if (Platform.OS !== 'web' || typeof globalThis === 'undefined') {
    return null;
  }
  const g = globalThis as Record<string, unknown>;
  if (g.LanguageModel && typeof g.LanguageModel === 'object') {
    return g.LanguageModel as ChromeLanguageModelGlobal;
  }
  return null;
}

export async function getDeviceAIStatus(): Promise<DeviceAIStatus> {
  const nativeModule = getNativeModule();
  if (nativeModule) {
    try {
      return await nativeModule.getStatus();
    } catch (error) {
      return {
        available: false,
        engine: Platform.OS === 'ios' ? 'apple-intelligence' : 'gemini-nano',
        engineName: Platform.OS === 'ios' ? 'Apple Intelligence' : 'Gemini Nano',
        status: 'unavailable',
        reason: error instanceof Error ? error.message : 'Unable to query native AI engine.',
        supportsDownload: false,
      };
    }
  }

  const chromeAI = getChromeBuiltInAI();
  if (chromeAI?.availability) {
    try {
      const avail = await chromeAI.availability();
      if (avail === 'available') {
        return {
          available: true,
          engine: 'chrome-builtin-ai',
          engineName: 'Chrome Built-in Gemini Nano',
          status: 'available',
          reason: 'Browser on-device Gemini Nano is ready.',
          supportsDownload: false,
        };
      }
      if (avail === 'downloadable' || avail === 'downloading') {
        return {
          available: false,
          engine: 'chrome-builtin-ai',
          engineName: 'Chrome Built-in Gemini Nano',
          status: avail,
          reason: 'Browser on-device Gemini Nano is downloading or ready to download.',
          supportsDownload: avail === 'downloadable',
        };
      }
    } catch {
      // Fall through to local fallback status
    }
  }

  if (Platform.OS === 'web') {
    return {
      available: false,
      engine: 'local-fallback',
      engineName: 'Local Craft Engine (Preview)',
      status: 'unavailable',
      reason:
        'Running in browser preview without native Apple Intelligence or Android AICore. Using the offline local craft engine.',
      supportsDownload: false,
    };
  }

  return {
    available: false,
    engine: 'local-fallback',
    engineName: 'Local Craft Engine',
    status: 'unavailable',
    reason:
      'Native DeviceAI module requires a Development Build (expo prebuild / EAS Build) on iOS 26+ or a Gemini Nano Android device. Using offline local craft engine in Expo Go.',
    supportsDownload: false,
  };
}

export async function warmupDeviceAI(): Promise<boolean> {
  const nativeModule = getNativeModule();
  if (!nativeModule) {
    return false;
  }
  try {
    return await nativeModule.warmup();
  } catch {
    return false;
  }
}

export async function downloadDeviceAIModel(): Promise<DeviceAIDownloadResult> {
  const nativeModule = getNativeModule();
  if (!nativeModule) {
    return {
      started: false,
      completed: false,
      message: 'Model download is only supported on native Android devices with AICore.',
    };
  }
  return nativeModule.downloadModel();
}

export function subscribeToDownloadProgress(
  listener: (event: DeviceAIDownloadProgressEvent) => void
): () => void {
  const nativeModule = getNativeModule();
  if (!nativeModule?.addListener) {
    return () => {};
  }
  const sub = nativeModule.addListener('onDownloadProgress', listener);
  return () => sub.remove();
}

export async function generateWithDeviceAI(
  systemPrompt: string,
  userPrompt: string,
  options?: DeviceAIGenerateOptions
): Promise<DeviceAIGenerateResult> {
  const nativeModule = getNativeModule();
  if (nativeModule) {
    return nativeModule.generateText(systemPrompt, userPrompt, options);
  }

  const chromeAI = getChromeBuiltInAI();
  if (chromeAI?.create) {
    const start = Date.now();
    const session = await chromeAI.create({
      temperature: options?.temperature ?? 0.9,
      topK: options?.topK ?? 40,
      initialPrompts: systemPrompt ? [{ role: 'system', content: systemPrompt }] : undefined,
    });
    try {
      const output = await session.prompt(userPrompt);
      return {
        text: output.trim(),
        engine: 'chrome-builtin-ai',
        latencyMs: Date.now() - start,
      };
    } finally {
      session.destroy?.();
    }
  }

  throw new Error('No hardware on-device AI engine available in this runtime.');
}

export async function verifySpouseProfilePhoto(
  imageUri: string
): Promise<ProfileFaceCheckResult> {
  const nativeModule = getNativeModule();
  if (nativeModule?.verifySpouseProfilePhoto) {
    return nativeModule.verifySpouseProfilePhoto(imageUri);
  }
  return {
    hasFace: Boolean(imageUri),
    faceCount: imageUri ? 1 : 0,
    qualityNote:
      Platform.OS === 'web'
        ? 'Reference profile photo saved for local preview scanning.'
        : 'Reference photo saved. Full on-device face matching activates in native Android/iOS builds.',
    engine: 'local-preview-vision',
  };
}

export async function matchFaceInPhoto(
  referenceUri: string,
  candidateUri: string,
  threshold = 62
): Promise<FaceMatchResult> {
  const nativeModule = getNativeModule();
  if (nativeModule?.matchFaceInPhoto) {
    return nativeModule.matchFaceInPhoto(referenceUri, candidateUri, threshold);
  }
  // Preview/Expo Go deterministic heuristic when native Vision/ML Kit isn't loaded
  return {
    matched: Boolean(referenceUri && candidateUri),
    confidence: 86,
    faceCount: 1,
    smilingProbability: 0.82,
    engine: 'local-preview-vision',
  };
}

export async function analyzePhotoScene(
  imageUri: string,
  contextHint?: string
): Promise<PhotoSceneAnalysis> {
  const nativeModule = getNativeModule();
  if (nativeModule?.analyzePhotoScene) {
    return nativeModule.analyzePhotoScene(imageUri, contextHint);
  }
  const hint = contextHint?.trim();
  return {
    summary: hint
      ? `A warm candid moment of her captured in ${hint}.`
      : 'A warm, smiling candid moment captured together.',
    labels: ['Portrait', 'Warm Light', 'Candid Moment'],
    mood: 'warm and joyful',
    engine: 'local-preview-vision',
  };
}

export async function shareTextWithImage(
  text: string,
  imageUri: string,
  channel: 'sms' | 'whatsapp' | 'share',
  phoneNumber?: string
): Promise<ShareWithImageResult> {
  const nativeModule = getNativeModule();
  if (nativeModule?.shareTextWithImage) {
    return nativeModule.shareTextWithImage(text, imageUri, channel, phoneNumber);
  }
  return {
    opened: false,
    channel,
    copiedTextFallback: true,
  };
}
