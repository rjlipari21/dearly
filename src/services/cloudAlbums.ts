import {
  analyzePhotoScene,
  matchFaceInPhoto,
} from '../../modules/device-ai';
import type {
  CloudPhotoProvider,
  ConnectedCloudAlbum,
  PhotoScanProgress,
  ScannedPhotoMemory,
} from '../types';

export interface OnlineAlbumPhotoItem {
  id: string;
  url: string;
  takenAt?: string;
}

export interface ResolvedOnlineAlbum {
  provider: CloudPhotoProvider;
  title: string;
  shareUrl: string;
  photos: OnlineAlbumPhotoItem[];
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

/**
 * Extracts album title and full photo URLs from a Google Photos shared album page HTML.
 */
export function parseGooglePhotosAlbumHtml(html: string): {
  title: string;
  photos: OnlineAlbumPhotoItem[];
} {
  const ogTitleMatch =
    html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i) ??
    html.match(/<meta\s+content=["']([^"']+)["']\s+property=["']og:title["']/i) ??
    html.match(/<title>([^<]+)<\/title>/i);

  let title = ogTitleMatch ? decodeHtmlEntities(ogTitleMatch[1]) : 'Google Photos Album';
  title = title.replace(/\s*[-–|]\s*Google Photos\s*$/i, '').trim() || 'Google Photos Album';

  // Google Photos shared album pages embed photo media bases as https://lh3.googleusercontent.com/pw/<id>
  const regex = /https:\/\/lh3\.googleusercontent\.com\/pw\/[A-Za-z0-9_-]{30,}/g;
  const seen = new Set<string>();
  const photos: OnlineAlbumPhotoItem[] = [];

  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    const baseUrl = match[0];
    if (seen.has(baseUrl)) continue;
    seen.add(baseUrl);
    photos.push({
      id: `gp_${baseUrl.slice(-18)}`,
      url: `${baseUrl}=w1024-h1024`,
    });
  }

  return { title, photos };
}

/**
 * Extracts the iCloud Shared Album stream token from URLs such as:
 * - https://www.icloud.com/sharedalbum/#B0zGqkRUiG12345
 * - https://www.icloud.com/sharedalbum/en-us/#B0zGqkRUiG12345
 */
export function extractAppleSharedAlbumToken(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  const hashMatch = trimmed.match(/#([A-Za-z0-9_-]{8,})/);
  if (hashMatch) return hashMatch[1];

  const pathMatch = trimmed.match(/sharedalbum\/(?:[a-z]{2}-[a-z]{2}\/)?([A-Za-z0-9_-]{8,})/i);
  if (pathMatch) return pathMatch[1];

  return null;
}

export function validateOnlineAlbumUrl(
  provider: CloudPhotoProvider,
  rawUrl: string
): { valid: boolean; normalizedUrl: string; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, normalizedUrl: '', error: 'Paste an album share link first.' };
  }

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  if (provider === 'google_photos') {
    const ok =
      /^https:\/\/(photos\.app\.goo\.gl\/[A-Za-z0-9_-]+|photos\.google\.com\/share\/.+)/i.test(
        withScheme
      );
    if (!ok) {
      return {
        valid: false,
        normalizedUrl: withScheme,
        error:
          'Enter a Google Photos shared album link (e.g. https://photos.app.goo.gl/... from Google Photos → Album → Share → Create link).',
      };
    }
    return { valid: true, normalizedUrl: withScheme };
  }

  const token = extractAppleSharedAlbumToken(withScheme);
  if (!token || !/icloud\.com/i.test(withScheme)) {
    return {
      valid: false,
      normalizedUrl: withScheme,
      error:
        'Enter an Apple iCloud Shared Album link (e.g. https://www.icloud.com/sharedalbum/#... with Public Website enabled in Apple Photos).',
    };
  }
  return { valid: true, normalizedUrl: withScheme };
}

export async function fetchGooglePhotosOnlineAlbum(
  shareUrl: string
): Promise<ResolvedOnlineAlbum> {
  const check = validateOnlineAlbumUrl('google_photos', shareUrl);
  if (!check.valid) {
    throw new Error(check.error);
  }

  const response = await fetch(check.normalizedUrl, {
    method: 'GET',
    redirect: 'follow',
    headers: {
      Accept: 'text/html,application/xhtml+xml',
    },
  });

  if (!response.ok) {
    throw new Error(
      `Google Photos returned HTTP ${response.status}. Make sure link sharing is turned ON for this album.`
    );
  }

  const html = await response.text();
  const parsed = parseGooglePhotosAlbumHtml(html);

  if (parsed.photos.length === 0) {
    throw new Error(
      'No photos were found in that Google Photos link. Verify it is an album share link with link sharing enabled.'
    );
  }

  return {
    provider: 'google_photos',
    title: parsed.title,
    shareUrl: check.normalizedUrl,
    photos: parsed.photos,
  };
}

interface AppleStreamPhoto {
  photoGuid?: string;
  dateCreated?: string;
  derivatives?: Record<
    string,
    { checksum?: string; width?: string | number; height?: string | number; fileSize?: string | number }
  >;
}

interface AppleWebStreamResponse {
  streamName?: string;
  photos?: AppleStreamPhoto[];
}

interface AppleWebAssetUrlsResponse {
  items?: Record<string, { url_location?: string; url_path?: string }>;
}

export async function fetchApplePhotosOnlineAlbum(
  shareUrl: string
): Promise<ResolvedOnlineAlbum> {
  const check = validateOnlineAlbumUrl('apple_photos', shareUrl);
  if (!check.valid) {
    throw new Error(check.error);
  }

  const token = extractAppleSharedAlbumToken(check.normalizedUrl);
  if (!token) {
    throw new Error('Could not read the Apple Shared Album token from that link.');
  }

  let host = 'p23-sharedstreams.icloud.com';
  const fetchStream = (targetHost: string) =>
    fetch(`https://${targetHost}/${token}/sharedstreams/webstream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ streamCtag: null }),
    });

  let streamResp = await fetchStream(host);

  // Apple returns HTTP 330 with X-Apple-MMe-Host when the album lives on another partition
  if (streamResp.status === 330) {
    const redirectedHost =
      streamResp.headers.get('X-Apple-MMe-Host') ??
      streamResp.headers.get('x-apple-mme-host');
    if (redirectedHost) {
      host = redirectedHost.trim();
      streamResp = await fetchStream(host);
    }
  }

  if (!streamResp.ok) {
    throw new Error(
      `Apple iCloud returned HTTP ${streamResp.status}. Confirm "Public Website" is turned ON for this Shared Album in Apple Photos.`
    );
  }

  const streamData = (await streamResp.json()) as AppleWebStreamResponse;
  const rawPhotos = streamData.photos ?? [];
  if (rawPhotos.length === 0) {
    throw new Error('This Apple Shared Album appears to be empty.');
  }

  const photoGuids = rawPhotos
    .map((p) => p.photoGuid)
    .filter((g): g is string => Boolean(g))
    .slice(0, 60);

  const assetResp = await fetch(`https://${host}/${token}/sharedstreams/webasseturls`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ photoGuids }),
  });

  if (!assetResp.ok) {
    throw new Error(`Could not resolve Apple Shared Album photo URLs (HTTP ${assetResp.status}).`);
  }

  const assetData = (await assetResp.json()) as AppleWebAssetUrlsResponse;
  const urlItems = assetData.items ?? {};
  const photos: OnlineAlbumPhotoItem[] = [];

  for (const photo of rawPhotos.slice(0, 60)) {
    const derivatives = Object.values(photo.derivatives ?? {});
    // Prefer a medium/large derivative (~700-1600px) for fast & accurate on-device face matching
    const sorted = derivatives
      .filter((d) => Boolean(d.checksum))
      .sort((a, b) => Number(b.width ?? 0) - Number(a.width ?? 0));
    const chosen = sorted.find((d) => Number(d.width ?? 0) <= 1600) ?? sorted[0];
    const checksum = chosen?.checksum;
    if (!checksum) continue;

    const loc = urlItems[checksum];
    if (!loc?.url_location || !loc?.url_path) continue;

    photos.push({
      id: `ap_${photo.photoGuid ?? checksum}`,
      url: `https://${loc.url_location}${loc.url_path}`,
      takenAt: photo.dateCreated,
    });
  }

  if (photos.length === 0) {
    throw new Error('No downloadable image URLs were found in this Apple Shared Album.');
  }

  return {
    provider: 'apple_photos',
    title: streamData.streamName?.trim() || 'Apple Shared Album',
    shareUrl: check.normalizedUrl,
    photos,
  };
}

export async function resolveOnlineAlbum(
  provider: CloudPhotoProvider,
  shareUrl: string
): Promise<ResolvedOnlineAlbum> {
  return provider === 'google_photos'
    ? fetchGooglePhotosOnlineAlbum(shareUrl)
    : fetchApplePhotosOnlineAlbum(shareUrl);
}

export async function scanOnlineAlbumForSpouse(params: {
  album: ConnectedCloudAlbum;
  referencePhotoUri: string;
  maxPhotos?: number;
  matchThreshold?: number;
  existingAssetIds?: Set<string>;
  onProgress?: (progress: PhotoScanProgress) => void;
  shouldCancel?: () => boolean;
}): Promise<{
  scannedCount: number;
  totalInAlbum: number;
  matchedMemories: ScannedPhotoMemory[];
  cancelled: boolean;
}> {
  const {
    album,
    referencePhotoUri,
    maxPhotos = 40,
    matchThreshold = 62,
    existingAssetIds = new Set<string>(),
    onProgress,
    shouldCancel,
  } = params;

  const resolved = await resolveOnlineAlbum(album.provider, album.shareUrl);
  const toScan = resolved.photos.slice(0, maxPhotos);
  const matchedMemories: ScannedPhotoMemory[] = [];
  let scannedCount = 0;

  const providerName =
    album.provider === 'google_photos' ? 'Google Photos' : 'Apple Photos';

  for (const photo of toScan) {
    if (shouldCancel?.()) {
      return {
        scannedCount,
        totalInAlbum: resolved.photos.length,
        matchedMemories,
        cancelled: true,
      };
    }

    scannedCount += 1;
    onProgress?.({
      total: toScan.length,
      scanned: scannedCount,
      matched: matchedMemories.length,
      currentAlbum: resolved.title,
      phase: 'scanning',
    });

    if (existingAssetIds.has(photo.id)) {
      continue;
    }

    try {
      const faceMatch = await matchFaceInPhoto(
        referencePhotoUri,
        photo.url,
        matchThreshold
      );
      if (!faceMatch.matched) {
        continue;
      }

      onProgress?.({
        total: toScan.length,
        scanned: scannedCount,
        matched: matchedMemories.length,
        currentAlbum: resolved.title,
        phase: 'analyzing',
      });

      const scene = await analyzePhotoScene(
        photo.url,
        `${providerName} album "${resolved.title}"`
      );

      matchedMemories.push({
        id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        assetId: photo.id,
        uri: scene.thumbnailUri ?? photo.url,
        albumTitle: resolved.title,
        takenAt: photo.takenAt,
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
      // Skip individual photo errors without stopping the online album scan
    }
  }

  onProgress?.({
    total: toScan.length,
    scanned: scannedCount,
    matched: matchedMemories.length,
    currentAlbum: resolved.title,
    phase: 'done',
  });

  return {
    scannedCount,
    totalInAlbum: resolved.photos.length,
    matchedMemories,
    cancelled: false,
  };
}
