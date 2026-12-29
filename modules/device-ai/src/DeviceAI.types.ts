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
