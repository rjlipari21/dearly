import type { DeviceAIEngineId } from '../../modules/device-ai';

export type OccasionId =
  | 'good_morning'
  | 'thinking_of_you'
  | 'romantic'
  | 'funny'
  | 'flirty'
  | 'support'
  | 'date_night'
  | 'apology';

export type ToneId =
  | 'warm'
  | 'playful'
  | 'poetic'
  | 'cheeky'
  | 'grounded'
  | 'passionate';

export type LengthId = 'short' | 'medium' | 'expressive';

export type VaultCategory =
  | 'pet_name'
  | 'inside_joke'
  | 'memory'
  | 'favorite'
  | 'quirk'
  | 'milestone';

export interface VaultItem {
  id: string;
  category: VaultCategory;
  text: string;
  createdAt: string;
  lastUsedAt?: string;
  useCount: number;
}

export type ImportantDateKind =
  | 'anniversary'
  | 'birthday'
  | 'first_met'
  | 'milestone'
  | 'custom';

export interface ImportantDate {
  id: string;
  label: string;
  date: string;
  kind: ImportantDateKind;
  note?: string;
  createdAt: string;
}

export type DesignMode = 'auto' | 'pixel' | 'iphone';

export interface WifeProfile {
  wifeName: string;
  phoneNumber: string;
  anniversaryDate: string;
  yourSignOff: string;
  emojisEnabled: boolean;
  preferredChannel: 'sms' | 'whatsapp';
  profilePhotoUri?: string;
  profilePhotoVerified?: boolean;
  profilePhotoNote?: string;
}

export interface LocalPhotoAlbum {
  id: string;
  title: string;
  assetCount: number;
  isAllPhotos?: boolean;
  isDemo?: boolean;
}

export type CloudPhotoProvider = 'google_photos' | 'apple_photos';

export interface ConnectedCloudAlbum {
  id: string;
  provider: CloudPhotoProvider;
  title: string;
  shareUrl: string;
  photoCount: number;
  addedAt: string;
  lastScannedAt?: string;
}

export interface ScannedPhotoMemory {
  id: string;
  assetId: string;
  uri: string;
  albumTitle: string;
  takenAt?: string;
  matchConfidence: number; // 0-100
  faceCount: number;
  sceneSummary: string;
  sceneLabels: string[];
  mood: string;
  analysisEngine: string;
  scannedAt: string;
  usedCount: number;
  lastUsedAt?: string;
}

export interface PhotoScanProgress {
  total: number;
  scanned: number;
  matched: number;
  currentAlbum: string;
  phase: 'idle' | 'scanning' | 'analyzing' | 'done';
}

export interface UniquenessReport {
  score: number; // 0-100 (100 = completely novel)
  isUnique: boolean;
  maxSimilarity: number; // 0-1
  closestMatchId?: string;
  closestMatchPreview?: string;
  repeatedPhrases: string[];
  openingClashes: boolean;
}

export interface GeneratedDraft {
  id: string;
  text: string;
  occasion: OccasionId;
  tone: ToneId;
  length: LengthId;
  engine: DeviceAIEngineId;
  latencyMs: number;
  attempts: number;
  angleLabel: string;
  usedVaultItems: VaultItem[];
  photoMemoryId?: string;
  photoMemoryUri?: string;
  photoMemorySummary?: string;
  uniqueness: UniquenessReport;
  createdAt: string;
  contextNote?: string;
}

export interface HistoryEntry {
  id: string;
  text: string;
  occasion: OccasionId;
  tone: ToneId;
  length: LengthId;
  engine: DeviceAIEngineId;
  uniquenessScore: number;
  usedVaultIds: string[];
  photoMemoryId?: string;
  createdAt: string;
  sentAt?: string;
  sentVia?: 'sms' | 'whatsapp' | 'copy' | 'share';
  isFavorite: boolean;
  contextNote?: string;
}

export interface ReminderSettings {
  enabled: boolean;
  hour: number; // 0-23
  minute: number; // 0-59
  daysOfWeek: number[]; // 0 = Sun ... 6 = Sat
  rotateOccasions: boolean;
  preferredOccasion: OccasionId;
}

export interface GenerationRequest {
  occasion: OccasionId;
  tone: ToneId;
  length: LengthId;
  contextNote?: string;
  pinnedVaultIds?: string[];
  photoMemory?: ScannedPhotoMemory;
  avoidTexts?: string[];
}

export interface OccasionMeta {
  id: OccasionId;
  label: string;
  shortLabel: string;
  description: string;
  icon: string;
  accent: string;
  defaultTone: ToneId;
}

export interface ToneMeta {
  id: ToneId;
  label: string;
  description: string;
}
