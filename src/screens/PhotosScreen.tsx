import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useApp } from '../context/AppContext';
import {
  resolveOnlineAlbum,
  scanOnlineAlbumForSpouse,
} from '../services/cloudAlbums';
import { triggerLightHaptic, triggerSuccessHaptic } from '../services/messaging';
import {
  listLocalPhotoAlbums,
  openManagePhotoAccess,
  pickAndAnalyzePhotosForSpouse,
  pickSpouseProfilePhoto,
  recoverPendingProfilePhoto,
  scanAlbumForSpousePhotos,
} from '../services/photoScanner';
import { useFluidTheme } from '../theme/ThemeContext';
import type { FluidTheme } from '../theme/fluidTheme';
import type {
  CloudPhotoProvider,
  ConnectedCloudAlbum,
  LocalPhotoAlbum,
  PhotoScanProgress,
  ScannedPhotoMemory,
} from '../types';

interface PhotosScreenProps {
  onCraftFromPhoto: (memory: ScannedPhotoMemory) => void;
  initialProvider?: CloudPhotoProvider | null;
}

const SENSITIVITY_OPTIONS = [
  { label: 'Relaxed', threshold: 54 },
  { label: 'Balanced', threshold: 62 },
  { label: 'Strict', threshold: 72 },
];

function formatPhotoDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

export function PhotosScreen({
  onCraftFromPhoto,
  initialProvider = null,
}: PhotosScreenProps) {
  const {
    profile,
    photoMemories,
    cloudAlbums,
    updateProfile,
    addCloudAlbum,
    updateCloudAlbumMeta,
    deleteCloudAlbum,
    addScannedPhotoMemories,
    updatePhotoMemorySummary,
    deletePhotoMemory,
    savePhotoMemoryToVault,
  } = useApp();

  const { theme } = useFluidTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [albums, setAlbums] = useState<LocalPhotoAlbum[]>([]);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [limitedAccess, setLimitedAccess] = useState(false);
  const [loadingAlbums, setLoadingAlbums] = useState(false);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [activeCloudProvider, setActiveCloudProvider] =
    useState<CloudPhotoProvider | null>(initialProvider);
  const [cloudUrlInput, setCloudUrlInput] = useState('');
  const [connectingAlbum, setConnectingAlbum] = useState(false);
  const [threshold, setThreshold] = useState(62);
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<PhotoScanProgress | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const cancelRef = useRef(false);

  useEffect(() => {
    if (initialProvider) {
      setActiveCloudProvider(initialProvider);
      setCloudUrlInput('');
    }
  }, [initialProvider]);

  const wifeName = profile.wifeName.trim() || 'your wife';

  const loadAlbums = async (showSuccessBanner = false) => {
    setLoadingAlbums(true);
    try {
      const result = await listLocalPhotoAlbums();
      if (!result.permission.granted) {
        setStatusBanner(
          result.permission.message ??
            'Grant photo access to scan device albums on-device.'
        );
        return;
      }
      setLimitedAccess(result.permission.accessPrivileges === 'limited');
      setAlbums(result.albums);
      if (result.albums.length > 0 && !selectedAlbumId) {
        setSelectedAlbumId(result.albums[0].id);
      }
      if (showSuccessBanner) {
        setStatusBanner(
          result.albums.length === 0
            ? 'No local folders found. Select Google Photos or Apple Photos above.'
            : `Loaded ${result.albums.length} device album${result.albums.length === 1 ? '' : 's'}.`
        );
      }
    } catch (error) {
      setStatusBanner(
        error instanceof Error
          ? `Could not load albums: ${error.message}`
          : 'Could not load device albums.'
      );
    } finally {
      setLoadingAlbums(false);
    }
  };

  const applyProfilePhotoResult = async (res: {
    cancelled: boolean;
    uri?: string;
    check?: { hasFace: boolean; qualityNote: string };
  }) => {
    if (res.cancelled || !res.uri) {
      if (res.check?.qualityNote) {
        setStatusBanner(res.check.qualityNote);
      }
      return;
    }

    updateProfile({
      profilePhotoUri: res.uri,
      profilePhotoVerified: res.check?.hasFace ?? false,
      profilePhotoNote: res.check?.qualityNote,
    });
    setStatusBanner(
      res.check?.hasFace
        ? `Reference photo verified on-device.`
        : res.check?.qualityNote ??
            'Photo loaded — a bright front-facing close-up matches best.'
    );
    if (res.check?.hasFace) {
      await triggerSuccessHaptic();
      if (albums.length === 0) {
        loadAlbums(false);
      }
    }
  };

  useEffect(() => {
    if (Platform.OS === 'web') {
      loadAlbums(false);
    } else if (Platform.OS === 'android') {
      recoverPendingProfilePhoto()
        .then((recovered) => {
          if (recovered) applyProfilePhotoResult(recovered);
        })
        .catch(() => {});
    }
  }, []);

  const handlePickProfilePhoto = async () => {
    if (pickingPhoto) return;
    setPickingPhoto(true);
    try {
      await triggerLightHaptic();
      const res = await pickSpouseProfilePhoto();
      await applyProfilePhotoResult(res);
    } catch (error) {
      setStatusBanner(
        error instanceof Error
          ? `Could not load photo: ${error.message}`
          : 'Could not load selected photo.'
      );
    } finally {
      setPickingPhoto(false);
    }
  };

  const handleUseDemoProfile = () => {
    updateProfile({
      profilePhotoUri: 'demo://spouse-profile',
      profilePhotoVerified: true,
      profilePhotoNote: 'Preview reference face active.',
    });
    setStatusBanner('Preview reference photo active.');
    if (albums.length === 0) {
      loadAlbums(false);
    }
  };

  const handleClearProfilePhoto = () => {
    updateProfile({
      profilePhotoUri: undefined,
      profilePhotoVerified: false,
      profilePhotoNote: undefined,
    });
    setStatusBanner('Removed reference photo.');
  };

  const handlePasteCloudLink = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (text?.trim()) {
        setCloudUrlInput(text.trim());
      } else {
        setStatusBanner('Clipboard is empty — copy a shared album link first.');
      }
    } catch {
      setStatusBanner('Paste the shared album link into the box.');
    }
  };

  const handleConnectCloudAlbum = async () => {
    if (!activeCloudProvider || connectingAlbum) return;
    setConnectingAlbum(true);
    setStatusBanner(null);
    try {
      await triggerLightHaptic();
      const resolved = await resolveOnlineAlbum(activeCloudProvider, cloudUrlInput);
      const saved: ConnectedCloudAlbum = {
        id: `cloud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        provider: resolved.provider,
        title: resolved.title,
        shareUrl: resolved.shareUrl,
        photoCount: resolved.photos.length,
        addedAt: new Date().toISOString(),
      };
      addCloudAlbum(saved);
      setCloudUrlInput('');
      setActiveCloudProvider(null);
      await triggerSuccessHaptic();
      setStatusBanner(
        `Connected "${saved.title}" (${saved.photoCount} photos). Tap Scan to find ${wifeName}.`
      );
    } catch (error) {
      setStatusBanner(
        error instanceof Error ? error.message : 'Could not load album link.'
      );
    } finally {
      setConnectingAlbum(false);
    }
  };

  const handleScanCloudAlbum = async (album: ConnectedCloudAlbum) => {
    if (!profile.profilePhotoUri) {
      setStatusBanner(`Choose a reference photo of ${wifeName} first.`);
      return;
    }
    cancelRef.current = false;
    setScanning(true);
    setStatusBanner(null);
    try {
      await triggerLightHaptic();
      const existingIds = new Set(photoMemories.map((m) => m.assetId));
      const result = await scanOnlineAlbumForSpouse({
        album,
        referencePhotoUri: profile.profilePhotoUri,
        maxPhotos: 40,
        matchThreshold: threshold,
        existingAssetIds: existingIds,
        onProgress: setScanProgress,
        shouldCancel: () => cancelRef.current,
      });
      updateCloudAlbumMeta(album.id, {
        photoCount: result.totalInAlbum,
        lastScannedAt: new Date().toISOString(),
      });
      if (result.matchedMemories.length > 0) {
        addScannedPhotoMemories(result.matchedMemories);
        await triggerSuccessHaptic();
        setStatusBanner(
          `Found ${result.matchedMemories.length} photo${result.matchedMemories.length === 1 ? '' : 's'} of ${wifeName} in "${album.title}".`
        );
      } else {
        setStatusBanner(
          result.cancelled
            ? `Stopped after ${result.scannedCount} photos.`
            : `Scanned ${result.scannedCount} photos — no new matches. Try Relaxed sensitivity.`
        );
      }
    } catch (error) {
      setStatusBanner(
        error instanceof Error ? error.message : 'Could not scan online album.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handleScanSelectedLocalAlbum = async () => {
    if (!profile.profilePhotoUri) {
      setStatusBanner(`Choose a reference photo of ${wifeName} first.`);
      return;
    }
    const album = albums.find((a) => a.id === selectedAlbumId) ?? albums[0];
    if (!album) {
      await loadAlbums(true);
      return;
    }
    cancelRef.current = false;
    setScanning(true);
    setStatusBanner(null);
    try {
      const existingIds = new Set(photoMemories.map((m) => m.assetId));
      const result = await scanAlbumForSpousePhotos({
        referencePhotoUri: profile.profilePhotoUri,
        album,
        maxPhotos: 30,
        matchThreshold: threshold,
        existingAssetIds: existingIds,
        onProgress: setScanProgress,
        shouldCancel: () => cancelRef.current,
      });
      if (result.matchedMemories.length > 0) {
        addScannedPhotoMemories(result.matchedMemories);
        await triggerSuccessHaptic();
        setStatusBanner(
          `Found ${result.matchedMemories.length} photo${result.matchedMemories.length === 1 ? '' : 's'} of ${wifeName} in "${album.title}".`
        );
      } else {
        setStatusBanner(
          result.cancelled
            ? `Stopped after ${result.scannedCount} photos.`
            : `Scanned ${result.scannedCount} photos — no new matches.`
        );
      }
    } catch (error) {
      setStatusBanner(
        error instanceof Error ? error.message : 'Could not scan device album.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handlePickIndividualPhotos = async () => {
    if (!profile.profilePhotoUri) {
      setStatusBanner(`Choose a reference photo of ${wifeName} first.`);
      return;
    }
    cancelRef.current = false;
    setScanning(true);
    setStatusBanner(null);
    try {
      const existingIds = new Set(photoMemories.map((m) => m.assetId));
      const result = await pickAndAnalyzePhotosForSpouse({
        referencePhotoUri: profile.profilePhotoUri,
        matchThreshold: threshold,
        filterByFace: true,
        existingAssetIds: existingIds,
        onProgress: setScanProgress,
        shouldCancel: () => cancelRef.current,
      });
      if (result.pickedCount === 0) return;
      if (result.matchedMemories.length > 0) {
        addScannedPhotoMemories(result.matchedMemories);
        await triggerSuccessHaptic();
        setStatusBanner(
          `Matched ${result.matchedMemories.length} of ${result.pickedCount} picked photo${result.pickedCount === 1 ? '' : 's'}.`
        );
      } else {
        setStatusBanner(
          `Checked ${result.pickedCount} picked photos — none matched at current sensitivity.`
        );
      }
    } catch (error) {
      setStatusBanner(
        error instanceof Error ? error.message : 'Could not pick photos.'
      );
    } finally {
      setScanning(false);
    }
  };

  const isRealImageUri = (uri?: string) =>
    Boolean(uri && !uri.startsWith('demo://'));

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Text style={styles.title}>Photos &amp; Face Match</Text>
        <Text style={styles.subtitle}>
          Profile pic, Google &amp; Apple album selection, and matched memories
        </Text>
      </View>

      {statusBanner && (
        <View style={styles.banner}>
          <Ionicons name="sparkles" size={16} color={theme.colors.primary} />
          <Text style={styles.bannerText}>{statusBanner}</Text>
        </View>
      )}

      {/* 1. Reference Profile Pic */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{wifeName}’s Reference Photo</Text>
        <View style={styles.profileRow}>
          <Pressable onPress={handlePickProfilePhoto} style={styles.avatarWrap}>
            {isRealImageUri(profile.profilePhotoUri) ? (
              <Image
                source={{ uri: profile.profilePhotoUri }}
                style={styles.avatarImg}
              />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Ionicons
                  name={profile.profilePhotoUri ? 'person-circle' : 'camera-outline'}
                  size={34}
                  color={theme.colors.primary}
                />
              </View>
            )}
            {profile.profilePhotoVerified && (
              <View style={styles.verifiedDot}>
                <Ionicons name="checkmark" size={12} color={theme.colors.white} />
              </View>
            )}
          </Pressable>

          <View style={{ flex: 1, gap: 8 }}>
            <Text style={styles.helperText}>
              {profile.profilePhotoNote ||
                `Pick a clear close-up of ${wifeName} for 100% on-device face matching.`}
            </Text>

            <View style={styles.rowWrap}>
              <Pressable
                onPress={handlePickProfilePhoto}
                disabled={pickingPhoto}
                style={styles.smallPrimaryBtn}
              >
                {pickingPhoto ? (
                  <ActivityIndicator size="small" color={theme.colors.white} />
                ) : (
                  <Ionicons
                    name="image-outline"
                    size={15}
                    color={theme.colors.white}
                  />
                )}
                <Text style={styles.smallPrimaryText}>
                  {pickingPhoto
                    ? 'Verifying...'
                    : profile.profilePhotoUri
                      ? 'Change Photo'
                      : 'Choose Photo'}
                </Text>
              </Pressable>

              {Platform.OS === 'web' && !profile.profilePhotoUri && (
                <Pressable
                  onPress={handleUseDemoProfile}
                  style={styles.smallTonalBtn}
                >
                  <Text style={styles.smallTonalText}>Demo Profile</Text>
                </Pressable>
              )}

              {profile.profilePhotoUri && (
                <Pressable
                  onPress={handleClearProfilePhoto}
                  style={styles.smallTonalBtn}
                >
                  <Text style={styles.smallTonalText}>Remove</Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </View>

      {/* 2. Album & Pic Selection Config */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Album &amp; Photo Selection</Text>

        {/* Separate Google & Apple Album Buttons */}
        <View style={styles.providerStack}>
          <Pressable
            onPress={() => {
              triggerLightHaptic();
              setActiveCloudProvider((prev) =>
                prev === 'google_photos' ? null : 'google_photos'
              );
              setCloudUrlInput('');
            }}
            style={[
              styles.providerBtn,
              activeCloudProvider === 'google_photos' && styles.providerBtnActive,
            ]}
          >
            <View
              style={[
                styles.providerBadge,
                activeCloudProvider === 'google_photos' &&
                  styles.providerBadgeActive,
              ]}
            >
              <Ionicons
                name="logo-google"
                size={18}
                color={
                  activeCloudProvider === 'google_photos'
                    ? theme.colors.white
                    : '#1A73E8'
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.providerTitle,
                  activeCloudProvider === 'google_photos' &&
                    styles.providerTitleActive,
                ]}
              >
                Select Google Photos Album
              </Text>
              <Text
                style={[
                  styles.providerSub,
                  activeCloudProvider === 'google_photos' &&
                    styles.providerSubActive,
                ]}
              >
                Online shared album scan or Google Photos picker
              </Text>
            </View>
            <Ionicons
              name={
                activeCloudProvider === 'google_photos'
                  ? 'chevron-up'
                  : 'chevron-forward'
              }
              size={16}
              color={
                activeCloudProvider === 'google_photos'
                  ? theme.colors.white
                  : theme.colors.inkTertiary
              }
            />
          </Pressable>

          <Pressable
            onPress={() => {
              triggerLightHaptic();
              setActiveCloudProvider((prev) =>
                prev === 'apple_photos' ? null : 'apple_photos'
              );
              setCloudUrlInput('');
            }}
            style={[
              styles.providerBtn,
              activeCloudProvider === 'apple_photos' && styles.providerBtnActive,
            ]}
          >
            <View
              style={[
                styles.providerBadge,
                activeCloudProvider === 'apple_photos' &&
                  styles.providerBadgeActive,
              ]}
            >
              <Ionicons
                name="logo-apple"
                size={19}
                color={
                  activeCloudProvider === 'apple_photos'
                    ? theme.colors.white
                    : theme.colors.ink
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.providerTitle,
                  activeCloudProvider === 'apple_photos' &&
                    styles.providerTitleActive,
                ]}
              >
                Select Apple Photos Album
              </Text>
              <Text
                style={[
                  styles.providerSub,
                  activeCloudProvider === 'apple_photos' &&
                    styles.providerSubActive,
                ]}
              >
                iCloud Shared Album link or Apple Photos library
              </Text>
            </View>
            <Ionicons
              name={
                activeCloudProvider === 'apple_photos'
                  ? 'chevron-up'
                  : 'chevron-forward'
              }
              size={16}
              color={
                activeCloudProvider === 'apple_photos'
                  ? theme.colors.white
                  : theme.colors.inkTertiary
              }
            />
          </Pressable>
        </View>

        {/* Expandable Cloud Album Panel */}
        {activeCloudProvider && (
          <View style={styles.cloudPanel}>
            <View style={styles.rowBetween}>
              <Text style={styles.cloudPanelTitle}>
                {activeCloudProvider === 'google_photos'
                  ? 'Google Photos Album'
                  : 'Apple Photos Album'}
              </Text>
              <Pressable
                onPress={() =>
                  Linking.openURL(
                    activeCloudProvider === 'google_photos'
                      ? 'https://photos.google.com/albums'
                      : 'https://www.icloud.com/photos'
                  ).catch(() => {})
                }
              >
                <Text style={styles.linkText}>
                  Open {activeCloudProvider === 'google_photos' ? 'Google' : 'iCloud'} ↗
                </Text>
              </Pressable>
            </View>

            <Text style={styles.helperText}>
              {activeCloudProvider === 'google_photos'
                ? 'Open an album in Google Photos → Share → Create link, then paste below to scan the whole album.'
                : Platform.OS === 'ios'
                  ? 'Load your Apple Photos library directly below, or paste an iCloud Shared Album link (Public Website on):'
                  : 'Turn on "Public Website" on an Apple Shared Album, copy its iCloud link, and paste below:'}
            </Text>

            {activeCloudProvider === 'apple_photos' && Platform.OS === 'ios' && (
              <Pressable
                onPress={() => {
                  setActiveCloudProvider(null);
                  loadAlbums(true);
                }}
                style={styles.accentTonalBtn}
              >
                <Ionicons
                  name="albums-outline"
                  size={16}
                  color={theme.colors.onPrimarySoft}
                />
                <Text style={styles.accentTonalText}>
                  Load My Apple Photos Library
                </Text>
              </Pressable>
            )}

            <View style={styles.linkInputRow}>
              <TextInput
                value={cloudUrlInput}
                onChangeText={setCloudUrlInput}
                placeholder={
                  activeCloudProvider === 'google_photos'
                    ? 'https://photos.app.goo.gl/...'
                    : 'https://www.icloud.com/sharedalbum/#...'
                }
                placeholderTextColor={theme.colors.inkTertiary}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={styles.linkInput}
              />
              <Pressable onPress={handlePasteCloudLink} style={styles.pasteBtn}>
                <Text style={styles.smallTonalText}>Paste</Text>
              </Pressable>
            </View>

            <Pressable
              onPress={handleConnectCloudAlbum}
              disabled={connectingAlbum || !cloudUrlInput.trim()}
              style={[
                styles.primaryBtn,
                { opacity: connectingAlbum || !cloudUrlInput.trim() ? 0.45 : 1 },
              ]}
            >
              {connectingAlbum ? (
                <ActivityIndicator size="small" color={theme.colors.white} />
              ) : (
                <Ionicons
                  name="cloud-done-outline"
                  size={17}
                  color={theme.colors.white}
                />
              )}
              <Text style={styles.primaryBtnText}>
                {connectingAlbum ? 'Connecting...' : 'Connect Online Album'}
              </Text>
            </Pressable>

            {activeCloudProvider === 'google_photos' && (
              <Pressable
                onPress={handlePickIndividualPhotos}
                disabled={scanning}
                style={styles.accentTonalBtn}
              >
                <Ionicons
                  name="images-outline"
                  size={16}
                  color={theme.colors.onPrimarySoft}
                />
                <Text style={styles.accentTonalText}>
                  Or Browse Google Photos App Picker
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {/* Connected Online Albums */}
        {cloudAlbums.length > 0 && (
          <View style={styles.group}>
            <Text style={styles.label}>
              CONNECTED ALBUMS ({cloudAlbums.length})
            </Text>
            {cloudAlbums.map((album) => (
              <View key={album.id} style={styles.connectedRow}>
                <Ionicons
                  name={
                    album.provider === 'google_photos'
                      ? 'logo-google'
                      : 'logo-apple'
                  }
                  size={16}
                  color={
                    album.provider === 'google_photos'
                      ? '#1A73E8'
                      : theme.colors.ink
                  }
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.connectedTitle} numberOfLines={1}>
                    {album.title}
                  </Text>
                  <Text style={styles.connectedMeta}>
                    {album.photoCount} photos
                  </Text>
                </View>
                <Pressable
                  onPress={() => handleScanCloudAlbum(album)}
                  disabled={scanning}
                  style={styles.scanPill}
                >
                  <Text style={styles.scanPillText}>Scan</Text>
                </Pressable>
                <Pressable
                  onPress={() => deleteCloudAlbum(album.id)}
                  hitSlop={8}
                >
                  <Ionicons
                    name="trash-outline"
                    size={16}
                    color={theme.colors.inkTertiary}
                  />
                </Pressable>
              </View>
            ))}
          </View>
        )}

        {/* Face Matching Sensitivity */}
        <View style={styles.group}>
          <Text style={styles.label}>FACE MATCHING SENSITIVITY</Text>
          <View style={styles.segmentTrack}>
            {SENSITIVITY_OPTIONS.map((opt) => {
              const active = threshold === opt.threshold;
              return (
                <Pressable
                  key={opt.label}
                  onPress={() => setThreshold(opt.threshold)}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      active && styles.segmentTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Device Folders & Pick Specific Photos */}
        <View style={styles.divider} />

        <View style={styles.group}>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>DEVICE FOLDERS</Text>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              {limitedAccess && (
                <Pressable onPress={() => openManagePhotoAccess()}>
                  <Text style={styles.linkText}>Manage</Text>
                </Pressable>
              )}
              <Pressable onPress={() => loadAlbums(true)}>
                <Text style={styles.linkText}>
                  {loadingAlbums ? 'Loading...' : 'Refresh'}
                </Text>
              </Pressable>
            </View>
          </View>

          {albums.length === 0 ? (
            <Pressable
              onPress={() => loadAlbums(true)}
              disabled={loadingAlbums}
              style={styles.tonalFullBtn}
            >
              <Ionicons
                name="folder-open-outline"
                size={16}
                color={theme.colors.ink}
              />
              <Text style={styles.smallTonalText}>
                {loadingAlbums ? 'Loading Folders...' : 'Load Device Folders'}
              </Text>
            </Pressable>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.pillRow}
            >
              {albums.map((album) => {
                const selected = album.id === selectedAlbumId;
                return (
                  <Pressable
                    key={album.id}
                    onPress={() => setSelectedAlbumId(album.id)}
                    style={[
                      styles.albumPill,
                      selected && styles.albumPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.albumPillText,
                        selected && styles.albumPillTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {album.title} ({album.assetCount})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          <View style={styles.btnRow}>
            <Pressable
              onPress={handleScanSelectedLocalAlbum}
              disabled={scanning || albums.length === 0}
              style={[
                styles.tonalBtn,
                { opacity: scanning || albums.length === 0 ? 0.45 : 1 },
              ]}
            >
              <Ionicons
                name="scan-outline"
                size={16}
                color={theme.colors.ink}
              />
              <Text style={styles.smallTonalText}>Scan Folder</Text>
            </Pressable>

            <Pressable
              onPress={handlePickIndividualPhotos}
              disabled={scanning}
              style={[styles.tonalBtn, { opacity: scanning ? 0.45 : 1 }]}
            >
              <Ionicons
                name="images-outline"
                size={16}
                color={theme.colors.ink}
              />
              <Text style={styles.smallTonalText}>Pick Photos</Text>
            </Pressable>
          </View>
        </View>

        {/* Live Scan Progress */}
        {scanning && scanProgress && (
          <View style={styles.progressBox}>
            <View style={styles.rowBetween}>
              <Text style={styles.progressTitle} numberOfLines={1}>
                Scanning {scanProgress.currentAlbum} ({scanProgress.scanned}/
                {scanProgress.total})
              </Text>
              <Pressable onPress={() => (cancelRef.current = true)}>
                <Text style={styles.cancelText}>Stop</Text>
              </Pressable>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${
                      scanProgress.total > 0
                        ? Math.round(
                            (scanProgress.scanned / scanProgress.total) * 100
                          )
                        : 10
                    }%`,
                  },
                ]}
              />
            </View>
          </View>
        )}
      </View>

      {/* 3. Matched Photo Memories */}
      <View style={styles.group}>
        <Text style={[styles.label, { paddingHorizontal: 4 }]}>
          MATCHED PHOTOS ({photoMemories.length})
        </Text>

        {photoMemories.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.helperText}>
              Matched photos of {wifeName} appear here. Tap any match to craft a
              unique note with that photo ready to attach.
            </Text>
          </View>
        ) : (
          photoMemories.map((mem) => {
            const editing = editingMemoryId === mem.id;
            return (
              <View key={mem.id} style={styles.card}>
                <View style={styles.memoryTop}>
                  {isRealImageUri(mem.uri) ? (
                    <Image
                      source={{ uri: mem.uri }}
                      style={styles.memoryThumb}
                    />
                  ) : (
                    <View style={styles.memoryThumbPlaceholder}>
                      <Ionicons
                        name="image"
                        size={24}
                        color={theme.colors.primary}
                      />
                    </View>
                  )}

                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.rowBetween}>
                      <View style={styles.matchBadge}>
                        <Text style={styles.matchBadgeText}>
                          {mem.matchConfidence}% match
                        </Text>
                      </View>
                      <Text style={styles.metaSmall} numberOfLines={1}>
                        {mem.albumTitle}
                        {formatPhotoDate(mem.takenAt)
                          ? ` · ${formatPhotoDate(mem.takenAt)}`
                          : ''}
                      </Text>
                    </View>

                    {editing ? (
                      <View style={{ gap: 8 }}>
                        <TextInput
                          value={editingText}
                          onChangeText={setEditingText}
                          multiline
                          style={styles.editInput}
                        />
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <Pressable
                            onPress={() => {
                              updatePhotoMemorySummary(mem.id, editingText);
                              setEditingMemoryId(null);
                            }}
                            style={styles.smallPrimaryBtn}
                          >
                            <Text style={styles.smallPrimaryText}>Save</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => setEditingMemoryId(null)}
                            style={styles.smallTonalBtn}
                          >
                            <Text style={styles.smallTonalText}>Cancel</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <Text style={styles.memorySummary}>{mem.sceneSummary}</Text>
                    )}
                  </View>
                </View>

                <View style={styles.memoryActions}>
                  <Pressable
                    onPress={() => {
                      triggerLightHaptic();
                      onCraftFromPhoto(mem);
                    }}
                    style={styles.usePhotoBtn}
                  >
                    <Ionicons
                      name="sparkles"
                      size={15}
                      color={theme.colors.white}
                    />
                    <Text style={styles.usePhotoBtnText}>Use in Message</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      setEditingMemoryId(mem.id);
                      setEditingText(mem.sceneSummary);
                    }}
                    style={styles.iconBtn}
                    accessibilityLabel="Edit summary"
                  >
                    <Ionicons
                      name="create-outline"
                      size={17}
                      color={theme.colors.ink}
                    />
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      savePhotoMemoryToVault(mem);
                      setStatusBanner('Saved photo memory to Her Profile.');
                    }}
                    style={styles.iconBtn}
                    accessibilityLabel="Save to Her Profile"
                  >
                    <Ionicons
                      name="heart-outline"
                      size={17}
                      color={theme.colors.primary}
                    />
                  </Pressable>

                  <Pressable
                    onPress={() => deletePhotoMemory(mem.id)}
                    style={styles.iconBtn}
                    accessibilityLabel="Delete match"
                  >
                    <Ionicons
                      name="trash-outline"
                      size={17}
                      color={theme.colors.inkTertiary}
                    />
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

function createStyles(theme: FluidTheme) {
  const { colors, radius, fonts } = theme;
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    content: {
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 28,
      gap: 14,
    },
    header: {
      gap: 3,
      paddingHorizontal: 2,
    },
    title: {
      fontFamily: fonts.display,
      fontSize: theme.isIPhone ? 28 : 26,
      fontWeight: '700',
      color: colors.ink,
      letterSpacing: theme.isIPhone ? -0.5 : -0.2,
    },
    subtitle: {
      fontFamily: fonts.body,
      fontSize: 13,
      color: colors.inkSecondary,
    },
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.primarySoft,
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderRadius: radius.md,
    },
    bannerText: {
      flex: 1,
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '600',
      color: colors.onPrimarySoft,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: 16,
      borderWidth: theme.cardBorderWidth,
      borderColor: colors.border,
      gap: 12,
      ...theme.shadow,
    },
    cardTitle: {
      fontFamily: fonts.display,
      fontSize: 17,
      fontWeight: '700',
      color: colors.ink,
    },
    helperText: {
      fontFamily: fonts.body,
      fontSize: 13,
      lineHeight: 18,
      color: colors.inkSecondary,
    },
    profileRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    avatarWrap: {
      width: 72,
      height: 72,
      borderRadius: 36,
      position: 'relative',
    },
    avatarImg: {
      width: 72,
      height: 72,
      borderRadius: 36,
      borderWidth: 2,
      borderColor: colors.primary,
    },
    avatarPlaceholder: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    verifiedDot: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: colors.emerald,
      borderWidth: 2,
      borderColor: colors.white,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    smallPrimaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 40,
      paddingHorizontal: 14,
      borderRadius: radius.button,
      backgroundColor: colors.primary,
    },
    smallPrimaryText: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '700',
      color: colors.white,
    },
    smallTonalBtn: {
      minHeight: 40,
      paddingHorizontal: 13,
      borderRadius: radius.button,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    smallTonalText: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '700',
      color: colors.ink,
    },
    providerStack: {
      gap: 9,
    },
    providerBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      minHeight: 60,
      paddingHorizontal: 13,
      paddingVertical: 11,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceMuted,
    },
    providerBtnActive: {
      backgroundColor: colors.primary,
    },
    providerBadge: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    providerBadgeActive: {
      backgroundColor: 'rgba(255,255,255,0.2)',
    },
    providerTitle: {
      fontFamily: fonts.body,
      fontSize: 14,
      fontWeight: '700',
      color: colors.ink,
    },
    providerTitleActive: {
      color: colors.white,
    },
    providerSub: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.inkSecondary,
      marginTop: 1,
    },
    providerSubActive: {
      color: 'rgba(255,255,255,0.88)',
    },
    cloudPanel: {
      backgroundColor: colors.bg,
      borderRadius: radius.md,
      padding: 13,
      gap: 10,
    },
    cloudPanelTitle: {
      fontFamily: fonts.body,
      fontSize: 14,
      fontWeight: '700',
      color: colors.ink,
    },
    rowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    linkText: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '700',
      color: theme.isIPhone ? colors.accentBlue : colors.primary,
    },
    linkInputRow: {
      flexDirection: 'row',
      gap: 8,
      alignItems: 'center',
    },
    linkInput: {
      flex: 1,
      minHeight: 44,
      backgroundColor: colors.surface,
      borderRadius: radius.input,
      paddingHorizontal: 12,
      fontFamily: fonts.body,
      fontSize: 14,
      color: colors.ink,
    },
    pasteBtn: {
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: radius.input,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryBtn: {
      minHeight: 46,
      borderRadius: radius.button,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
    },
    primaryBtnText: {
      fontFamily: fonts.body,
      fontSize: 14,
      fontWeight: '700',
      color: colors.white,
    },
    accentTonalBtn: {
      minHeight: 44,
      borderRadius: radius.button,
      backgroundColor: colors.primarySoft,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingHorizontal: 12,
    },
    accentTonalText: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '700',
      color: colors.onPrimarySoft,
    },
    group: {
      gap: 8,
    },
    label: {
      fontFamily: fonts.body,
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.7,
      color: colors.inkTertiary,
    },
    connectedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.md,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    connectedTitle: {
      fontFamily: fonts.body,
      fontSize: 14,
      fontWeight: '700',
      color: colors.ink,
    },
    connectedMeta: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.inkSecondary,
    },
    scanPill: {
      minHeight: 34,
      paddingHorizontal: 13,
      borderRadius: radius.pill,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scanPillText: {
      fontFamily: fonts.body,
      fontSize: 12,
      fontWeight: '700',
      color: colors.white,
    },
    segmentTrack: {
      flexDirection: 'row',
      backgroundColor: colors.segmentTrack,
      borderRadius: theme.isIPhone ? 12 : radius.pill,
      padding: 4,
      gap: 4,
    },
    segmentBtn: {
      flex: 1,
      minHeight: 38,
      borderRadius: theme.isIPhone ? 9 : radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    segmentBtnActive: {
      backgroundColor: colors.segmentActiveBg,
      ...(theme.isIPhone ? theme.shadow : {}),
    },
    segmentText: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '600',
      color: colors.inkSecondary,
    },
    segmentTextActive: {
      color: theme.isIPhone ? colors.ink : colors.white,
      fontWeight: '700',
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.hairline,
    },
    pillRow: {
      gap: 7,
      paddingRight: 4,
    },
    albumPill: {
      minHeight: 38,
      maxWidth: 220,
      paddingHorizontal: 13,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceMuted,
      justifyContent: 'center',
    },
    albumPillActive: {
      backgroundColor: colors.ink,
    },
    albumPillText: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '600',
      color: colors.ink,
    },
    albumPillTextActive: {
      color: colors.white,
    },
    tonalFullBtn: {
      minHeight: 44,
      borderRadius: radius.button,
      backgroundColor: colors.surfaceMuted,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
    },
    btnRow: {
      flexDirection: 'row',
      gap: 8,
    },
    tonalBtn: {
      flex: 1,
      minHeight: 44,
      borderRadius: radius.button,
      backgroundColor: colors.surfaceMuted,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    progressBox: {
      backgroundColor: colors.bg,
      borderRadius: radius.md,
      padding: 12,
      gap: 8,
    },
    progressTitle: {
      flex: 1,
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '600',
      color: colors.ink,
    },
    cancelText: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '700',
      color: colors.danger,
    },
    progressTrack: {
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.surfaceMuted,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      backgroundColor: colors.primary,
    },
    memoryTop: {
      flexDirection: 'row',
      gap: 12,
    },
    memoryThumb: {
      width: 68,
      height: 68,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceMuted,
    },
    memoryThumbPlaceholder: {
      width: 68,
      height: 68,
      borderRadius: radius.md,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    matchBadge: {
      backgroundColor: colors.emeraldSoft,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radius.pill,
    },
    matchBadgeText: {
      fontFamily: fonts.body,
      fontSize: 11,
      fontWeight: '700',
      color: colors.emerald,
    },
    metaSmall: {
      fontFamily: fonts.body,
      fontSize: 11,
      color: colors.inkTertiary,
      flex: 1,
      textAlign: 'right',
    },
    memorySummary: {
      fontFamily: fonts.body,
      fontSize: 14,
      lineHeight: 20,
      color: colors.ink,
    },
    editInput: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.sm,
      padding: 10,
      fontFamily: fonts.body,
      fontSize: 14,
      color: colors.ink,
      minHeight: 54,
    },
    memoryActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    usePhotoBtn: {
      flex: 1,
      minHeight: 44,
      borderRadius: radius.button,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 12,
    },
    usePhotoBtnText: {
      fontFamily: fonts.body,
      fontSize: 14,
      fontWeight: '700',
      color: colors.white,
    },
    iconBtn: {
      width: 42,
      height: 42,
      borderRadius: radius.button,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
