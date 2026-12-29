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

export interface WifeProfile {
  wifeName: string;
  phoneNumber: string;
  anniversaryDate: string;
  yourSignOff: string;
  emojisEnabled: boolean;
  preferredChannel: 'sms' | 'whatsapp';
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
