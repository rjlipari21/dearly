import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library/legacy';
import { Platform } from 'react-native';
import {
  analyzePhotoScene,
  matchFaceInPhoto,
  verifySpouseProfilePhoto,
  type ProfileFaceCheckResult,
} from '../../modules/device-ai';
import type {
  LocalPhotoAlbum,
  PhotoScanProgress,
  ScannedPhotoMemory,
} from '../types';

export interface PickProfilePhotoResult {
  cancelled: boolean;
  uri?: string;
  check?: ProfileFaceCheckResult;
}

export interface AlbumPermissionResult {
  granted: boolean;
  canAskAgain: boolean;
  accessPrivileges?: 'all' | 'limited' | 'none';
  message?: string;
}

const DEMO_ALBUMS: LocalPhotoAlbum[] = [
  { id: 'demo_recent', title: 'Recent Camera Roll (Preview)', assetCount: 6, isDemo: true },
  { id: 'demo_trips', title: 'Weekend Trips (Preview)', assetCount: 4, isDemo: true },
];

const DEMO_PHOTOS: Record<
  string,
  Array<{
    assetId: string;
    takenAt: string;
    confidence: number;
    faceCount: number;
    summary: string;
    labels: string[];
    mood: string;
  }>
> = {
  demo_recent: [
    {
      assetId: 'demo_coffee_morning',
      takenAt: '2026-11-15T09:15:00.000Z',
      confidence: 94,
      faceCount: 1,
      summary:
        'Smiling over an iced latte at a sunlit cafe window table wearing a cozy cream knit sweater.',
      labels: ['Coffee', 'Cafe', 'Warm Light', 'Smile'],
      mood: 'joyful and relaxed',
    },
    {
      assetId: 'demo_golden_walk',
      takenAt: '2026-10-28T17:40:00.000Z',
      confidence: 91,
      faceCount: 2,
      summary:
        'Laughing together on a tree-lined park trail during golden hour with autumn leaves along the path.',
      labels: ['Outdoors', 'Sunset', 'Autumn', 'Together'],
      mood: 'warm and joyful',
    },
    {
      assetId: 'demo_dinner_toast',
      takenAt: '2026-12-06T20:10:00.000Z',
      confidence: 89,
      faceCount: 2,
      summary:
        'Candlelit dinner table with pasta plates and wine glasses, leaning in with a bright smile.',
      labels: ['Dinner', 'Restaurant', 'Candlelight', 'Date Night'],
      mood: 'romantic and glowing',
    },
  ],
  demo_trips: [
    {
      assetId: 'demo_coast_breeze',
      takenAt: '2026-09-12T16:20:00.000Z',
      confidence: 93,
      faceCount: 1,
      summary:
        'Standing near the ocean overlook with wind in her hair, sunglasses tucked in her collar, and blue water behind her.',
      labels: ['Ocean', 'Coastline', 'Travel', 'Sunshine'],
      mood: 'free-spirited and happy',
    },
    {
      assetId: 'demo_farmers_market',
      takenAt: '2026-10-04T11:05:00.000Z',
      confidence: 88,
      faceCount: 1,
      summary:
        'Holding a bouquet of fresh wildflowers at a sunny weekend farmers market stall.',
      labels: ['Flowers', 'Market', 'Weekend', 'Smile'],
      mood: 'bright and cheerful',
    },
  ],
};

function formatContextHint(albumTitle: string, creationTime?: number): string {
  const parts: string[] = [];
  if (albumTitle && !albumTitle.toLowerCase().includes('all recent')) {
    parts.push(`album "${albumTitle}"`);
  }
  if (creationTime) {
    const date = new Date(creationTime);
    if (!Number.isNaN(date.getTime())) {
      const monthYear = date.toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
      });
      const hour = date.getHours();
      const timeOfDay =
        hour < 11 ? 'morning' : hour < 16 ? 'afternoon' : hour < 20 ? 'evening' : 'night';
      parts.push(`taken in ${monthYear} (${timeOfDay})`);
    }
  }
  return parts.join(', ');
}

export async function finalizeProfilePhoto(
  uri: string
): Promise<PickProfilePhotoResult> {
  try {
    const check = await verifySpouseProfilePhoto(uri);
    return { cancelled: false, uri: check.persistedUri ?? uri, check };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to run on-device face check.';
    return {
      cancelled: false,
      uri,
      check: {
        hasFace: false,
        faceCount: 0,
        qualityNote: `Photo saved, but on-device face check returned: ${message}`,
        engine: 'error-fallback',
      },
    };
  }
}

export async function recoverPendingProfilePhoto(): Promise<PickProfilePhotoResult | null> {
  if (Platform.OS !== 'android') return null;
  try {
    const pending = await ImagePicker.getPendingResultAsync();
    if (!Array.isArray(pending) || pending.length === 0) return null;
    const latest = pending[pending.length - 1];
    if ('canceled' in latest && !latest.canceled && latest.assets?.[0]?.uri) {
      return finalizeProfilePhoto(latest.assets[0].uri);
    }
  } catch {
    // Ignore recovery errors
  }
  return null;
}

export async function pickSpouseProfilePhoto(): Promise<PickProfilePhotoResult> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      return {
        cancelled: true,
        check: {
          hasFace: false,
          faceCount: 0,
          qualityNote: 'Photo library permission is needed to choose a profile photo.',
          engine: 'permission',
        },
      };
    }
  }

  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.85,
  });

  if (picked.canceled || !picked.assets?.[0]?.uri) {
    return { cancelled: true };
  }

  return finalizeProfilePhoto(picked.assets[0].uri);
}

export async function ensurePhotoAlbumPermission(): Promise<AlbumPermissionResult> {
  if (Platform.OS === 'web') {
    return { granted: true, canAskAgain: true, accessPrivileges: 'all' };
  }

  const current = await MediaLibrary.getPermissionsAsync(false, ['photo']);
  if (current.granted) {
    return {
      granted: true,
      canAskAgain: current.canAskAgain,
      accessPrivileges: current.accessPrivileges,
    };
  }

  const requested = await MediaLibrary.requestPermissionsAsync(false, ['photo']);
  if (requested.granted) {
    return {
      granted: true,
      canAskAgain: requested.canAskAgain,
      accessPrivileges: requested.accessPrivileges,
    };
  }

  return {
    granted: false,
    canAskAgain: requested.canAskAgain,
    accessPrivileges: requested.accessPrivileges,
    message:
      'Photo access is needed to scan your device albums on-device. Allow Photos access in Settings, or use "Browse Google Photos / Apple Photos" above.',
  };
}

export async function openManagePhotoAccess(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await MediaLibrary.presentPermissionsPickerAsync(['photo']);
  } catch {
    // Ignore on OS versions that don't support limited permissions picker
  }
}

export async function listLocalPhotoAlbums(): Promise<{
  permission: AlbumPermissionResult;
  albums: LocalPhotoAlbum[];
}> {
  if (Platform.OS === 'web') {
    return {
      permission: { granted: true, canAskAgain: true, accessPrivileges: 'all' },
      albums: DEMO_ALBUMS,
    };
  }

  const permission = await ensurePhotoAlbumPermission();
  if (!permission.granted) {
    return { permission, albums: [] };
  }

  const [rawAlbums, totalPreview] = await Promise.all([
    MediaLibrary.getAlbumsAsync({ includeSmartAlbums: true }),
    MediaLibrary.getAssetsAsync({
      mediaType: ['photo'],
      first: 1,
    }),
  ]);

  const mapped: LocalPhotoAlbum[] = rawAlbums
    .filter((a) => a.assetCount > 0)
    .sort((a, b) => b.assetCount - a.assetCount)
    .slice(0, 30)
    .map((a) => ({
      id: a.id,
      title: a.title,
      assetCount: a.assetCount,
    }));

  const allPhotosAlbum: LocalPhotoAlbum = {
    id: '__all_recent__',
    title: 'All Recent Photos',
    assetCount: totalPreview.totalCount,
    isAllPhotos: true,
  };

  return {
    permission,
    albums: [allPhotosAlbum, ...mapped],
  };
}

export interface ScanAlbumOptions {
  referencePhotoUri: string;
  album: LocalPhotoAlbum;
  maxPhotos?: number;
  matchThreshold?: number;
  existingAssetIds?: Set<string>;
  onProgress?: (progress: PhotoScanProgress) => void;
  shouldCancel?: () => boolean;
}

export async function scanAlbumForSpousePhotos(
  options: ScanAlbumOptions
): Promise<{
  scannedCount: number;
  matchedMemories: ScannedPhotoMemory[];
  cancelled: boolean;
}> {
  const {
    referencePhotoUri,
    album,
    maxPhotos = 30,
    matchThreshold = 62,
    existingAssetIds = new Set<string>(),
    onProgress,
    shouldCancel,
  } = options;

  if (album.isDemo || Platform.OS === 'web') {
    const items = DEMO_PHOTOS[album.id] ?? DEMO_PHOTOS.demo_recent;
    const matchedMemories: ScannedPhotoMemory[] = [];
    for (let i = 0; i < items.length; i += 1) {
      if (shouldCancel?.()) {
        return { scannedCount: i, matchedMemories, cancelled: true };
      }
      const item = items[i];
      onProgress?.({
        total: items.length,
        scanned: i + 1,
        matched: matchedMemories.length,
        currentAlbum: album.title,
        phase: 'analyzing',
      });
      await new Promise((r) => setTimeout(r, 140));
      if (!existingAssetIds.has(item.assetId)) {
        matchedMemories.push({
          id: `photo_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          assetId: item.assetId,
          uri: referencePhotoUri,
          albumTitle: album.title.replace(' (Preview)', ''),
          takenAt: item.takenAt,
          matchConfidence: item.confidence,
          faceCount: item.faceCount,
          sceneSummary: item.summary,
          sceneLabels: item.labels,
          mood: item.mood,
          analysisEngine: 'local-preview-vision',
          scannedAt: new Date().toISOString(),
          usedCount: 0,
        });
      }
    }
    onProgress?.({
      total: items.length,
      scanned: items.length,
      matched: matchedMemories.length,
      currentAlbum: album.title,
      phase: 'done',
    });
    return { scannedCount: items.length, matchedMemories, cancelled: false };
  }

  const page = await MediaLibrary.getAssetsAsync({
    album: album.isAllPhotos ? undefined : album.id,
    mediaType: ['photo'],
    sortBy: [['creationTime', false]],
    first: maxPhotos,
  });

  const assets = page.assets;
  const matchedMemories: ScannedPhotoMemory[] = [];
  let scannedCount = 0;

  for (const asset of assets) {
    if (shouldCancel?.()) {
      return { scannedCount, matchedMemories, cancelled: true };
    }

    scannedCount += 1;
    onProgress?.({
      total: assets.length,
      scanned: scannedCount,
      matched: matchedMemories.length,
      currentAlbum: album.title,
      phase: 'scanning',
    });

    if (existingAssetIds.has(asset.id)) {
      continue;
    }

    try {
      let readableUri = asset.uri;
      if (Platform.OS === 'ios' || readableUri.startsWith('ph://')) {
        const info = await MediaLibrary.getAssetInfoAsync(asset);
        readableUri = info.localUri ?? info.uri ?? asset.uri;
      }

      const faceMatch = await matchFaceInPhoto(
        referencePhotoUri,
        readableUri,
        matchThreshold
      );

      if (!faceMatch.matched) {
        continue;
      }

      onProgress?.({
        total: assets.length,
        scanned: scannedCount,
        matched: matchedMemories.length,
        currentAlbum: album.title,
        phase: 'analyzing',
      });

      const hint = formatContextHint(album.title, asset.creationTime);
      const scene = await analyzePhotoScene(readableUri, hint);

      matchedMemories.push({
        id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        assetId: asset.id,
        uri: scene.thumbnailUri ?? readableUri,
        albumTitle: album.title,
        takenAt: asset.creationTime
          ? new Date(asset.creationTime).toISOString()
          : undefined,
        matchConfidence: faceMatch.confidence,
        faceCount: faceMatch.faceCount,
        sceneSummary: scene.summary,
        sceneLabels: scene.labels,
        mood: scene.mood,
        analysisEngine: scene.engine,
        scannedAt: new Date().toISOString(),
        usedCount: 0,
      });
    } catch {
      // Skip unreadable/corrupt individual photos without aborting the album scan
    }
  }

  onProgress?.({
    total: assets.length,
    scanned: scannedCount,
    matched: matchedMemories.length,
    currentAlbum: album.title,
    phase: 'done',
  });

  return { scannedCount, matchedMemories, cancelled: false };
}

/**
 * Opens the native OS Photo Picker on the Albums/Collections tab so users can select
 * photos directly from Google Photos cloud albums (Android System Photo Picker) or
 * Apple Photos albums (iOS PHPicker), then runs on-device spouse face matching & scene AI.
 */
export async function pickAndAnalyzePhotosForSpouse(params: {
  referencePhotoUri?: string;
  matchThreshold?: number;
  filterByFace?: boolean;
  existingAssetIds?: Set<string>;
  onProgress?: (progress: PhotoScanProgress) => void;
  shouldCancel?: () => boolean;
}): Promise<{
  pickedCount: number;
  matchedMemories: ScannedPhotoMemory[];
  cancelled: boolean;
}> {
  const {
    referencePhotoUri,
    matchThreshold = 60,
    filterByFace = true,
    existingAssetIds = new Set<string>(),
    onProgress,
    shouldCancel,
  } = params;

  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: 0,
    orderedSelection: true,
    defaultTab: 'albums',
    quality: 0.85,
  });

  if (picked.canceled || !picked.assets?.length) {
    return { pickedCount: 0, matchedMemories: [], cancelled: false };
  }

  const sourceLabel =
    Platform.OS === 'android'
      ? 'Google Photos'
      : Platform.OS === 'ios'
        ? 'Apple Photos'
        : 'Picked Album';

  const matchedMemories: ScannedPhotoMemory[] = [];
  const total = picked.assets.length;

  for (let i = 0; i < total; i += 1) {
    if (shouldCancel?.()) {
      return { pickedCount: i, matchedMemories, cancelled: true };
    }

    const asset = picked.assets[i];
    const assetKey = asset.assetId ?? asset.uri;

    onProgress?.({
      total,
      scanned: i + 1,
      matched: matchedMemories.length,
      currentAlbum: sourceLabel,
      phase: 'scanning',
    });

    if (existingAssetIds.has(assetKey)) {
      continue;
    }

    try {
      let confidence = 100;
      let faceCount = 1;

      if (filterByFace && referencePhotoUri) {
        const faceMatch = await matchFaceInPhoto(
          referencePhotoUri,
          asset.uri,
          matchThreshold
        );
        if (!faceMatch.matched) {
          continue;
        }
        confidence = faceMatch.confidence;
        faceCount = faceMatch.faceCount;
      }

      onProgress?.({
        total,
        scanned: i + 1,
        matched: matchedMemories.length,
        currentAlbum: sourceLabel,
        phase: 'analyzing',
      });

      const scene = await analyzePhotoScene(
        asset.uri,
        `from ${sourceLabel}`
      );

      matchedMemories.push({
        id: `photo_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        assetId: assetKey,
        uri: scene.thumbnailUri ?? asset.uri,
        albumTitle: sourceLabel,
        matchConfidence: confidence,
        faceCount,
        sceneSummary: scene.summary,
        sceneLabels: scene.labels,
        mood: scene.mood,
        analysisEngine: scene.engine,
        scannedAt: new Date().toISOString(),
        usedCount: 0,
      });
    } catch {
      // Skip individual failures gracefully
    }
  }

  onProgress?.({
    total,
    scanned: total,
    matched: matchedMemories.length,
    currentAlbum: sourceLabel,
    phase: 'done',
  });

  return { pickedCount: total, matchedMemories, cancelled: false };
}
