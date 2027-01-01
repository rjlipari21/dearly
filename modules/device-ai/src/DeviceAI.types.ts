export type DeviceAIEngineId =
  | 'apple-intelligence'
  | 'gemini-nano'
  | 'chrome-builtin-ai'
  | 'local-fallback';

export type DeviceAIAvailabilityState =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'not_enabled'
  | 'not_eligible'
  | 'unsupported_os'
  | 'unavailable';

export interface DeviceAIStatus {
  available: boolean;
  engine: DeviceAIEngineId;
  engineName: string;
  status: DeviceAIAvailabilityState;
  reason: string;
  supportsDownload: boolean;
}

export interface DeviceAIGenerateOptions {
  temperature?: number;
  maxTokens?: number;
  topK?: number;
}

export interface DeviceAIGenerateResult {
  text: string;
  engine: DeviceAIEngineId;
  latencyMs: number;
}

export interface DeviceAIDownloadResult {
  started: boolean;
  completed: boolean;
  bytesDownloaded?: number;
  message: string;
}

export interface DeviceAIDownloadProgressEvent {
  state: 'started' | 'progress' | 'completed' | 'failed';
  bytesDownloaded: number;
  error?: string;
}

export interface ProfileFaceCheckResult {
  hasFace: boolean;
  faceCount: number;
  qualityNote: string;
  engine: string;
  persistedUri?: string;
}

export interface FaceMatchResult {
  matched: boolean;
  confidence: number; // 0-100
  faceCount: number;
  smilingProbability?: number;
  engine: string;
}

export interface PhotoSceneAnalysis {
  summary: string;
  labels: string[];
  mood: string;
  engine: string;
  thumbnailUri?: string;
}

export interface ShareWithImageResult {
  opened: boolean;
  channel: 'sms' | 'whatsapp' | 'share';
  copiedTextFallback: boolean;
}
