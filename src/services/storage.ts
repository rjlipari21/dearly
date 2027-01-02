import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  ConnectedCloudAlbum,
  DesignMode,
  HistoryEntry,
  ImportantDate,
  ReminderSettings,
  ScannedPhotoMemory,
  VaultItem,
  WifeProfile,
} from '../types';

const KEYS = {
  PROFILE: '@dearly/profile_v1',
  VAULT: '@dearly/vault_v1',
  IMPORTANT_DATES: '@dearly/important_dates_v1',
  DESIGN_MODE: '@dearly/design_mode_v1',
  HISTORY: '@dearly/history_v1',
  REMINDERS: '@dearly/reminders_v1',
  PHOTO_MEMORIES: '@dearly/photo_memories_v1',
  CLOUD_ALBUMS: '@dearly/cloud_albums_v1',
};

export const DEFAULT_PROFILE: WifeProfile = {
  wifeName: 'Hannah',
  phoneNumber: '',
  anniversaryDate: '',
  yourSignOff: '',
  emojisEnabled: true,
  preferredChannel: 'sms',
};

export const DEFAULT_IMPORTANT_DATES: ImportantDate[] = [
  {
    id: 'date_seed_1',
    label: 'Wedding Anniversary',
    date: 'October 14',
    kind: 'anniversary',
    note: 'Coastal getaway & dancing in the rain',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'date_seed_2',
    label: 'Her Birthday',
    date: 'May 18',
    kind: 'birthday',
    note: 'Loves morning pastries and handwritten cards',
    createdAt: new Date().toISOString(),
  },
];

export const DEFAULT_VAULT: VaultItem[] = [
  {
    id: 'vault_seed_1',
    category: 'pet_name',
    text: 'love',
    createdAt: new Date().toISOString(),
    useCount: 0,
  },
  {
    id: 'vault_seed_2',
    category: 'favorite',
    text: 'iced oat lattes and cozy Thai takeout',
    createdAt: new Date().toISOString(),
    useCount: 0,
  },
  {
    id: 'vault_seed_3',
    category: 'quirk',
    text: 'the way you steal the warm spot on the couch the second I stand up',
    createdAt: new Date().toISOString(),
    useCount: 0,
  },
  {
    id: 'vault_seed_4',
    category: 'memory',
    text: 'our rainy Sunday road trip with the windows cracked and playlists going',
    createdAt: new Date().toISOString(),
    useCount: 0,
  },
  {
    id: 'vault_seed_5',
    category: 'inside_joke',
    text: 'our ongoing debate over who actually picks better movies',
    createdAt: new Date().toISOString(),
    useCount: 0,
  },
];

export const DEFAULT_REMINDERS: ReminderSettings = {
  enabled: false,
  hour: 9,
  minute: 30,
  daysOfWeek: [1, 2, 3, 4, 5],
  rotateOccasions: true,
  preferredOccasion: 'thinking_of_you',
};

export interface PersistedAppState {
  profile: WifeProfile;
  vault: VaultItem[];
  importantDates: ImportantDate[];
  designMode: DesignMode;
  history: HistoryEntry[];
  reminders: ReminderSettings;
  photoMemories: ScannedPhotoMemory[];
  cloudAlbums: ConnectedCloudAlbum[];
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function loadAppState(): Promise<PersistedAppState> {
  const [
    profile,
    vault,
    importantDates,
    designMode,
    history,
    reminders,
    photoMemories,
    cloudAlbums,
  ] = await Promise.all([
    readJson<WifeProfile>(KEYS.PROFILE, DEFAULT_PROFILE),
    readJson<VaultItem[]>(KEYS.VAULT, DEFAULT_VAULT),
    readJson<ImportantDate[]>(KEYS.IMPORTANT_DATES, DEFAULT_IMPORTANT_DATES),
    readJson<DesignMode>(KEYS.DESIGN_MODE, 'auto'),
    readJson<HistoryEntry[]>(KEYS.HISTORY, []),
    readJson<ReminderSettings>(KEYS.REMINDERS, DEFAULT_REMINDERS),
    readJson<ScannedPhotoMemory[]>(KEYS.PHOTO_MEMORIES, []),
    readJson<ConnectedCloudAlbum[]>(KEYS.CLOUD_ALBUMS, []),
  ]);
  return {
    profile,
    vault,
    importantDates,
    designMode,
    history,
    reminders,
    photoMemories,
    cloudAlbums,
  };
}

export async function saveProfile(profile: WifeProfile): Promise<void> {
  await AsyncStorage.setItem(KEYS.PROFILE, JSON.stringify(profile));
}

export async function saveVault(vault: VaultItem[]): Promise<void> {
  await AsyncStorage.setItem(KEYS.VAULT, JSON.stringify(vault));
}

export async function saveImportantDates(
  importantDates: ImportantDate[]
): Promise<void> {
  await AsyncStorage.setItem(
    KEYS.IMPORTANT_DATES,
    JSON.stringify(importantDates)
  );
}

export async function saveDesignMode(mode: DesignMode): Promise<void> {
  await AsyncStorage.setItem(KEYS.DESIGN_MODE, JSON.stringify(mode));
}

export async function saveHistory(history: HistoryEntry[]): Promise<void> {
  await AsyncStorage.setItem(KEYS.HISTORY, JSON.stringify(history));
}

export async function saveReminders(reminders: ReminderSettings): Promise<void> {
  await AsyncStorage.setItem(KEYS.REMINDERS, JSON.stringify(reminders));
}

export async function savePhotoMemories(
  photoMemories: ScannedPhotoMemory[]
): Promise<void> {
  await AsyncStorage.setItem(KEYS.PHOTO_MEMORIES, JSON.stringify(photoMemories));
}

export async function saveCloudAlbums(
  cloudAlbums: ConnectedCloudAlbum[]
): Promise<void> {
  await AsyncStorage.setItem(KEYS.CLOUD_ALBUMS, JSON.stringify(cloudAlbums));
}
