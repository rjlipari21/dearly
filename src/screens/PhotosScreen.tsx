import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useRef, useState } from 'react';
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
import { COLORS, FONTS, RADIUS, SHADOW } from '../theme/tokens';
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
        if (result.albums.length === 0) {
          setStatusBanner(
            'No local device folders found. Connect a Google Photos or Apple Photos online album above.'
          );
        } else {
          setStatusBanner(
            `Loaded ${result.albums.length} ${Platform.OS === 'ios' ? 'Apple Photos' : 'device'} album${result.albums.length === 1 ? '' : 's'}. Pick one below and tap Scan Local Album.`
          );
        }
      }
    } catch (error) {
      setStatusBanner(
        error instanceof Error
          ? `Could not load device albums: ${error.message}`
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
        ? `Profile photo verified on-device: ${res.check.qualityNote}`
        : res.check?.qualityNote ??
            'Photo loaded. Could not detect a clear face — try a well-lit front-facing close-up.'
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
          if (recovered) {
            applyProfilePhotoResult(recovered);
          }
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
          : 'Could not load the selected photo. Please try again.'
      );
    } finally {
      setPickingPhoto(false);
    }
  };

  const handleUseDemoProfile = () => {
    updateProfile({
      profilePhotoUri: 'demo://spouse-profile',
      profilePhotoVerified: true,
      profilePhotoNote: 'Preview reference face active for testing album scanning.',
    });
    setStatusBanner('Preview reference profile ready — select an album below.');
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
    setStatusBanner('Removed spouse profile photo.');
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
      setStatusBanner('Paste the album link directly into the box below.');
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
        `Connected "${saved.title}" (${saved.photoCount} photos). Tap "Scan Album" on it below to find photos of ${wifeName}!`
      );
    } catch (error) {
      setStatusBanner(
        error instanceof Error
          ? error.message
          : 'Could not load that online album link.'
      );
    } finally {
      setConnectingAlbum(false);
    }
  };

  const handleScanCloudAlbum = async (album: ConnectedCloudAlbum) => {
    if (!profile.profilePhotoUri) {
      setStatusBanner(`Choose a reference profile photo of ${wifeName} first.`);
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
          `Scanned ${result.scannedCount} of ${result.totalInAlbum} photos in "${album.title}" — found and analyzed ${result.matchedMemories.length} photo${result.matchedMemories.length === 1 ? '' : 's'} of ${wifeName}!`
        );
      } else {
        setStatusBanner(
          result.cancelled
            ? `Stopped scanning "${album.title}" after ${result.scannedCount} photos.`
            : `Scanned ${result.scannedCount} photos in "${album.title}" — no new face matches at current sensitivity. Try Relaxed sensitivity.`
        );
      }
    } catch (error) {
      setStatusBanner(
        error instanceof Error
          ? `Online album scan failed: ${error.message}`
          : 'Could not scan that online album.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handleScanSelectedLocalAlbum = async () => {
    if (!profile.profilePhotoUri) {
      setStatusBanner(`Choose a reference profile photo of ${wifeName} first.`);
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
          `Scanned ${result.scannedCount} photos in "${album.title}" — found and analyzed ${result.matchedMemories.length} new photo${result.matchedMemories.length === 1 ? '' : 's'} of ${wifeName}.`
        );
      } else {
        setStatusBanner(
          result.cancelled
            ? `Scan stopped after ${result.scannedCount} photos.`
            : `Scanned ${result.scannedCount} photos in "${album.title}" — no new matches found. Try Relaxed sensitivity or connect an online album above.`
        );
      }
    } catch (error) {
      setStatusBanner(
        error instanceof Error
          ? `Album scan error: ${error.message}`
          : 'Could not scan that album.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handlePickIndividualPhotos = async () => {
    if (!profile.profilePhotoUri) {
      setStatusBanner(`Choose a reference profile photo of ${wifeName} first.`);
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
          `Matched & analyzed ${result.matchedMemories.length} of ${result.pickedCount} picked photo${result.pickedCount === 1 ? '' : 's'}.`
        );
      } else {
        setStatusBanner(
          `Checked ${result.pickedCount} picked photos — none matched ${wifeName}'s face at current sensitivity.`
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
        <Text style={styles.title}>Photo Memories</Text>
        <Text style={styles.subtitle}>
          Connect Google Photos or Apple Photos online albums (or local device
          folders) so Dearly scans entire albums on-device for {wifeName}’s face
          and analyzes what’s in each shot.
        </Text>
      </View>

      {statusBanner && (
        <View style={styles.banner}>
          <Ionicons name="sparkles" size={16} color={COLORS.primary} />
          <Text style={styles.bannerText}>{statusBanner}</Text>
        </View>
      )}

      {/* Step 1: Spouse Reference Profile Photo */}
      <View style={styles.card}>
        <View style={styles.stepHeader}>
          <View style={styles.stepBadge}>
            <Text style={styles.stepBadgeText}>1</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{wifeName}’s Reference Profile Photo</Text>
            <Text style={styles.cardSubtitle}>
              Used locally on your device to identify her in albums
            </Text>
          </View>
        </View>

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
                  color={COLORS.primary}
                />
              </View>
            )}
            {profile.profilePhotoVerified && (
              <View style={styles.verifiedDot}>
                <Ionicons name="checkmark" size={12} color={COLORS.white} />
              </View>
            )}
          </Pressable>

          <View style={{ flex: 1, gap: 8 }}>
            {profile.profilePhotoNote ? (
              <Text style={styles.noteText}>{profile.profilePhotoNote}</Text>
            ) : (
              <Text style={styles.noteText}>
                Pick a clear, well-lit close-up of {wifeName} so on-device AI can
                recognize her accurately across albums.
              </Text>
            )}

            <View style={styles.profileBtnRow}>
              <Pressable
                onPress={handlePickProfilePhoto}
                disabled={pickingPhoto}
                style={({ pressed }) => [
                  styles.smallPrimaryBtn,
                  { opacity: pickingPhoto ? 0.65 : pressed ? 0.85 : 1 },
                ]}
              >
                {pickingPhoto ? (
                  <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                  <Ionicons name="image-outline" size={15} color={COLORS.white} />
                )}
                <Text style={styles.smallPrimaryBtnText}>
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
                  style={styles.smallOutlineBtn}
                >
                  <Text style={styles.smallOutlineBtnText}>Demo Profile</Text>
                </Pressable>
              )}

              {profile.profilePhotoUri && (
                <Pressable
                  onPress={handleClearProfilePhoto}
                  style={styles.smallOutlineBtn}
                >
                  <Text style={styles.smallOutlineBtnText}>Remove</Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </View>

      {/* Step 2: Select Online Albums (Google Photos + Apple Photos) & Local Folders */}
      <View style={styles.card}>
        <View style={styles.stepHeader}>
          <View style={styles.stepBadge}>
            <Text style={styles.stepBadgeText}>2</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Select Photo Albums to Scan</Text>
            <Text style={styles.cardSubtitle}>
              Connect entire Google Photos or Apple Photos online albums
            </Text>
          </View>
        </View>

        {/* Two Separate Full-Width Provider Buttons */}
        <View style={styles.providerStack}>
          <Pressable
            onPress={() => {
              triggerLightHaptic();
              setActiveCloudProvider((prev) =>
                prev === 'google_photos' ? null : 'google_photos'
              );
              setCloudUrlInput('');
            }}
            style={({ pressed }) => [
              styles.providerBtn,
              activeCloudProvider === 'google_photos' && styles.providerBtnActive,
              { opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <View
              style={[
                styles.providerIconBadge,
                activeCloudProvider === 'google_photos' &&
                  styles.providerIconBadgeActive,
              ]}
            >
              <Ionicons
                name="logo-google"
                size={18}
                color={
                  activeCloudProvider === 'google_photos'
                    ? COLORS.white
                    : '#2E6BD9'
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.providerBtnTitle,
                  activeCloudProvider === 'google_photos' &&
                    styles.providerBtnTitleActive,
                ]}
              >
                Select Google Photos Album
              </Text>
              <Text
                style={[
                  styles.providerBtnSub,
                  activeCloudProvider === 'google_photos' &&
                    styles.providerBtnSubActive,
                ]}
              >
                Scan an entire Google Photos online album or browse picker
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
                  ? COLORS.white
                  : COLORS.inkTertiary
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
            style={({ pressed }) => [
              styles.providerBtn,
              activeCloudProvider === 'apple_photos' && styles.providerBtnActive,
              { opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <View
              style={[
                styles.providerIconBadge,
                activeCloudProvider === 'apple_photos' &&
                  styles.providerIconBadgeActive,
              ]}
            >
              <Ionicons
                name="logo-apple"
                size={19}
                color={
                  activeCloudProvider === 'apple_photos'
                    ? COLORS.white
                    : COLORS.ink
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.providerBtnTitle,
                  activeCloudProvider === 'apple_photos' &&
                    styles.providerBtnTitleActive,
                ]}
              >
                Select Apple Photos Album
              </Text>
              <Text
                style={[
                  styles.providerBtnSub,
                  activeCloudProvider === 'apple_photos' &&
                    styles.providerBtnSubActive,
                ]}
              >
                Scan an iCloud Shared Album link or Apple Photos library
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
                  ? COLORS.white
                  : COLORS.inkTertiary
              }
            />
          </Pressable>
        </View>

        {/* Expandable Online Album Connector Panel */}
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
                <Text style={styles.inlineLink}>
                  Open {activeCloudProvider === 'google_photos' ? 'Google Photos' : 'iCloud'} ↗
                </Text>
              </Pressable>
            </View>

            <Text style={styles.cloudPanelHelp}>
              {activeCloudProvider === 'google_photos'
                ? 'To scan an entire online Google Photos album automatically: open the album in Google Photos → tap Share → Create link, then paste it below.'
                : Platform.OS === 'ios'
                  ? 'Tap below to load your Apple Photos / iCloud library directly, or paste an iCloud Shared Album link (Public Website enabled):'
                  : 'In Apple Photos (or iCloud.com), turn on "Public Website" for a Shared Album → copy its iCloud link, then paste below:'}
            </Text>

            {activeCloudProvider === 'apple_photos' && Platform.OS === 'ios' && (
              <Pressable
                onPress={() => {
                  setActiveCloudProvider(null);
                  loadAlbums(true);
                }}
                style={styles.iosLibraryBtn}
              >
                <Ionicons name="albums-outline" size={15} color={COLORS.primary} />
                <Text style={styles.iosLibraryBtnText}>
                  Load My Apple Photos / iCloud Albums Directly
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
                placeholderTextColor={COLORS.inkTertiary}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={styles.linkInput}
              />
              <Pressable
                onPress={handlePasteCloudLink}
                style={styles.pasteBtn}
              >
                <Text style={styles.pasteBtnText}>Paste</Text>
              </Pressable>
            </View>

            <Pressable
              onPress={handleConnectCloudAlbum}
              disabled={connectingAlbum || !cloudUrlInput.trim()}
              style={({ pressed }) => [
                styles.connectBtn,
                {
                  opacity:
                    connectingAlbum || !cloudUrlInput.trim()
                      ? 0.5
                      : pressed
                        ? 0.85
                        : 1,
                },
              ]}
            >
              {connectingAlbum ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <Ionicons name="cloud-done-outline" size={16} color={COLORS.white} />
              )}
              <Text style={styles.connectBtnText}>
                {connectingAlbum ? 'Loading Online Album...' : 'Connect Online Album'}
              </Text>
            </Pressable>

            {activeCloudProvider === 'google_photos' && (
              <Pressable
                onPress={handlePickIndividualPhotos}
                disabled={scanning}
                style={({ pressed }) => [
                  styles.iosLibraryBtn,
                  { opacity: scanning ? 0.55 : pressed ? 0.85 : 1 },
                ]}
              >
                <Ionicons name="images-outline" size={15} color={COLORS.primary} />
                <Text style={styles.iosLibraryBtnText}>
                  Or Browse Google Photos App Picker
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {/* Saved Online Albums Ready to Scan */}
        {cloudAlbums.length > 0 && (
          <View style={styles.savedCloudList}>
            <Text style={styles.sectionLabel}>
              CONNECTED ONLINE ALBUMS ({cloudAlbums.length})
            </Text>
            {cloudAlbums.map((album) => (
              <View key={album.id} style={styles.cloudAlbumCard}>
                <View style={styles.cloudAlbumTop}>
                  <Ionicons
                    name={
                      album.provider === 'google_photos'
                        ? 'logo-google'
                        : 'logo-apple'
                    }
                    size={16}
                    color={
                      album.provider === 'google_photos' ? '#2E6BD9' : COLORS.ink
                    }
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cloudAlbumTitle} numberOfLines={1}>
                      {album.title}
                    </Text>
                    <Text style={styles.cloudAlbumMeta}>
                      {album.provider === 'google_photos'
                        ? 'Google Photos'
                        : 'Apple Photos'}{' '}
                      · {album.photoCount} photos
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => handleScanCloudAlbum(album)}
                    disabled={scanning}
                    style={({ pressed }) => [
                      styles.scanCloudPill,
                      { opacity: scanning ? 0.55 : pressed ? 0.85 : 1 },
                    ]}
                  >
                    <Ionicons name="scan-outline" size={13} color={COLORS.white} />
                    <Text style={styles.scanCloudPillText}>Scan</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => deleteCloudAlbum(album.id)}
                    hitSlop={8}
                    accessibilityLabel={`Remove ${album.title}`}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={16}
                      color={COLORS.inkTertiary}
                    />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Face Match Sensitivity */}
        <View style={styles.sensitivityRow}>
          <Text style={styles.sectionLabel}>FACE MATCHING</Text>
          <View style={styles.sensitivityPills}>
            {SENSITIVITY_OPTIONS.map((opt) => {
              const active = threshold === opt.threshold;
              return (
                <Pressable
                  key={opt.label}
                  onPress={() => setThreshold(opt.threshold)}
                  style={[styles.sensPill, active && styles.sensPillActive]}
                >
                  <Text
                    style={[
                      styles.sensPillText,
                      active && styles.sensPillTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Scan Progress Bar */}
        {scanning && scanProgress && (
          <View style={styles.progressBox}>
            <View style={styles.rowBetween}>
              <Text style={styles.progressTitle}>
                {scanProgress.phase === 'analyzing'
                  ? `Analyzing scene in "${scanProgress.currentAlbum}"...`
                  : `Scanning "${scanProgress.currentAlbum}" (${scanProgress.scanned}/${scanProgress.total})`}
              </Text>
              <Pressable onPress={() => { cancelRef.current = true; }}>
                <Text style={styles.cancelLink}>Stop</Text>
              </Pressable>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${
                      scanProgress.total > 0
                        ? Math.round((scanProgress.scanned / scanProgress.total) * 100)
                        : 15
                    }%`,
                  },
                ]}
              />
            </View>
            <Text style={styles.progressSub}>
              Matched {scanProgress.matched} photo{scanProgress.matched === 1 ? '' : 's'} with {wifeName} so far
            </Text>
          </View>
        )}

        <View style={styles.divider} />

        {/* Local Device Folders Scanner */}
        <View style={styles.rowBetween}>
          <Text style={styles.sectionLabel}>
            {Platform.OS === 'ios' ? 'APPLE PHOTOS LIBRARY' : 'LOCAL DEVICE ALBUMS'}
          </Text>
          <View style={styles.inlineActions}>
            {limitedAccess && (
              <Pressable
                onPress={async () => {
                  await openManagePhotoAccess();
                  await loadAlbums(true);
                }}
              >
                <Text style={styles.inlineLink}>Manage Access</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => loadAlbums(true)}
              disabled={loadingAlbums}
              style={styles.refreshChip}
              accessibilityLabel="Reload device photo albums"
            >
              {loadingAlbums ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <Ionicons name="refresh" size={14} color={COLORS.primary} />
              )}
            </Pressable>
          </View>
        </View>

        {albums.length === 0 ? (
          <Pressable
            onPress={() => loadAlbums(true)}
            disabled={loadingAlbums}
            style={({ pressed }) => [
              styles.loadAlbumsBtn,
              { opacity: loadingAlbums ? 0.65 : pressed ? 0.8 : 1 },
            ]}
          >
            {loadingAlbums ? (
              <ActivityIndicator size="small" color={COLORS.ink} />
            ) : (
              <Ionicons name="folder-open-outline" size={17} color={COLORS.ink} />
            )}
            <Text style={styles.loadAlbumsText}>
              {loadingAlbums ? 'Loading Device Albums...' : 'Load Device Photo Albums'}
            </Text>
          </Pressable>
        ) : (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.albumScroll}
            >
              {albums.map((album) => {
                const selected = album.id === selectedAlbumId;
                return (
                  <Pressable
                    key={album.id}
                    onPress={() => setSelectedAlbumId(album.id)}
                    style={[styles.albumPill, selected && styles.albumPillSelected]}
                  >
                    <Ionicons
                      name={album.isAllPhotos ? 'images-outline' : 'folder-outline'}
                      size={14}
                      color={selected ? COLORS.white : COLORS.primary}
                    />
                    <Text
                      style={[
                        styles.albumPillText,
                        selected && styles.albumPillTextSelected,
                      ]}
                      numberOfLines={1}
                    >
                      {album.title} ({album.assetCount})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.localBtnRow}>
              <Pressable
                onPress={handleScanSelectedLocalAlbum}
                disabled={scanning}
                style={({ pressed }) => [
                  styles.scanLocalBtn,
                  { flex: 1.3, opacity: scanning ? 0.65 : pressed ? 0.85 : 1 },
                ]}
              >
                {scanning ? (
                  <ActivityIndicator size="small" color={COLORS.ink} />
                ) : (
                  <Ionicons name="scan-outline" size={15} color={COLORS.ink} />
                )}
                <Text style={styles.scanLocalText} numberOfLines={1}>
                  {scanning ? 'Scanning...' : 'Scan Local Album'}
                </Text>
              </Pressable>

              <Pressable
                onPress={handlePickIndividualPhotos}
                disabled={scanning}
                style={({ pressed }) => [
                  styles.scanLocalBtn,
                  { flex: 1, opacity: scanning ? 0.65 : pressed ? 0.85 : 1 },
                ]}
              >
                <Ionicons name="images-outline" size={15} color={COLORS.primary} />
                <Text style={styles.scanLocalText} numberOfLines={1}>
                  Pick Photos
                </Text>
              </Pressable>
            </View>
          </>
        )}
      </View>

      {/* Step 3: Matched Photo Memories */}
      <View style={styles.gallerySection}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionLabel}>
            MATCHED PHOTOS OF {wifeName.toUpperCase()} ({photoMemories.length})
          </Text>
        </View>

        {photoMemories.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="images-outline" size={30} color={COLORS.primary} />
            <Text style={styles.emptyTitle}>No scanned photo memories yet</Text>
            <Text style={styles.emptySubtitle}>
              Tap Google Photos or Apple Photos above to connect an online album,
              or scan a local device folder. Dearly matches {wifeName}’s face and
              analyzes what’s in each shot—privately on your device.
            </Text>
          </View>
        ) : (
          <View style={styles.memoryList}>
            {photoMemories.map((memory) => {
              const isEditing = editingMemoryId === memory.id;
              return (
                <View key={memory.id} style={styles.memoryCard}>
                  <View style={styles.memoryTop}>
                    {isRealImageUri(memory.uri) ? (
                      <Image
                        source={{ uri: memory.uri }}
                        style={styles.memoryThumb}
                      />
                    ) : (
                      <View style={styles.memoryThumbFallback}>
                        <Ionicons name="image" size={24} color={COLORS.primary} />
                      </View>
                    )}

                    <View style={{ flex: 1, gap: 6 }}>
                      <View style={styles.memoryBadgeRow}>
                        <View style={styles.matchBadge}>
                          <Ionicons
                            name="person-circle-outline"
                            size={13}
                            color={COLORS.emerald}
                          />
                          <Text style={styles.matchBadgeText}>
                            {memory.matchConfidence}% match
                          </Text>
                        </View>
                        <Text style={styles.memoryMetaText} numberOfLines={1}>
                          {memory.albumTitle}
                          {memory.takenAt ? ` · ${formatPhotoDate(memory.takenAt)}` : ''}
                        </Text>
                      </View>

                      {isEditing ? (
                        <View style={{ gap: 6 }}>
                          <TextInput
                            value={editingText}
                            onChangeText={setEditingText}
                            multiline
                            style={styles.editSummaryInput}
                          />
                          <View style={styles.editRow}>
                            <Pressable
                              onPress={() => {
                                updatePhotoMemorySummary(memory.id, editingText);
                                setEditingMemoryId(null);
                              }}
                              style={styles.saveTinyBtn}
                            >
                              <Text style={styles.saveTinyBtnText}>Save</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => setEditingMemoryId(null)}
                              style={styles.cancelTinyBtn}
                            >
                              <Text style={styles.cancelTinyBtnText}>Cancel</Text>
                            </Pressable>
                          </View>
                        </View>
                      ) : (
                        <Pressable
                          onPress={() => {
                            setEditingMemoryId(memory.id);
                            setEditingText(memory.sceneSummary);
                          }}
                        >
                          <Text style={styles.memorySummary}>
                            {memory.sceneSummary}
                          </Text>
                        </Pressable>
                      )}

                      {memory.sceneLabels.length > 0 && (
                        <View style={styles.labelWrap}>
                          {memory.sceneLabels.slice(0, 4).map((lbl) => (
                            <View key={lbl} style={styles.sceneTag}>
                              <Text style={styles.sceneTagText}>{lbl}</Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  </View>

                  <View style={styles.memoryActions}>
                    <Pressable
                      onPress={() => onCraftFromPhoto(memory)}
                      style={({ pressed }) => [
                        styles.craftBtn,
                        { opacity: pressed ? 0.85 : 1 },
                      ]}
                    >
                      <Ionicons name="sparkles" size={15} color={COLORS.white} />
                      <Text style={styles.craftBtnText}>Craft Text from Photo</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        savePhotoMemoryToVault(memory);
                        setStatusBanner('Saved photo memory into your Personalization Vault.');
                      }}
                      style={styles.iconSmallBtn}
                      accessibilityLabel="Save memory to Vault"
                    >
                      <Ionicons name="bookmark-outline" size={16} color={COLORS.ink} />
                    </Pressable>

                    <Pressable
                      onPress={() => deletePhotoMemory(memory.id)}
                      style={styles.iconSmallBtn}
                      accessibilityLabel="Remove scanned photo"
                    >
                      <Ionicons
                        name="trash-outline"
                        size={16}
                        color={COLORS.inkTertiary}
                      />
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      <View style={styles.privacyFoot}>
        <Ionicons name="shield-checkmark-outline" size={13} color={COLORS.inkTertiary} />
        <Text style={styles.privacyText}>
          Face matching &amp; Gemini Nano scene AI run 100% on-device
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  content: {
    padding: 18,
    paddingBottom: 36,
    gap: 16,
  },
  header: {
    gap: 4,
  },
  title: {
    fontFamily: FONTS.serif,
    fontSize: 26,
    fontWeight: '700',
    color: COLORS.ink,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.inkSecondary,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#E9C5CC',
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: COLORS.primary,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 13,
    ...SHADOW,
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  cardSubtitle: {
    fontSize: 12,
    color: COLORS.inkSecondary,
    marginTop: 1,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarWrap: {
    width: 78,
    height: 78,
    borderRadius: 39,
    position: 'relative',
  },
  avatarImg: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 2,
    borderColor: COLORS.primary,
  },
  avatarPlaceholder: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.primary,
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
    backgroundColor: COLORS.emerald,
    borderWidth: 2,
    borderColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteText: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.inkSecondary,
  },
  profileBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  smallPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  smallPrimaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  smallOutlineBtn: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  smallOutlineBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink,
  },
  providerStack: {
    gap: 9,
  },
  providerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 13,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: '#FCF9F5',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  providerBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  providerIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  providerIconBadgeActive: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderColor: 'rgba(255,255,255,0.35)',
  },
  providerBtnTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  providerBtnTitleActive: {
    color: COLORS.white,
  },
  providerBtnSub: {
    fontSize: 11,
    lineHeight: 15,
    color: COLORS.inkSecondary,
    marginTop: 1,
  },
  providerBtnSubActive: {
    color: '#FBE6EA',
  },
  cloudPanel: {
    backgroundColor: '#FCF9F5',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 13,
    gap: 10,
  },
  cloudPanelTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  cloudPanelHelp: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.inkSecondary,
  },
  iosLibraryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primarySoft,
  },
  iosLibraryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  linkInputRow: {
    flexDirection: 'row',
    gap: 7,
    alignItems: 'center',
  },
  linkInput: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
    color: COLORS.ink,
  },
  pasteBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  pasteBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
  },
  connectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
  },
  connectBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.white,
  },
  savedCloudList: {
    gap: 8,
  },
  cloudAlbumCard: {
    backgroundColor: '#FCF9F5',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  cloudAlbumTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  cloudAlbumTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  cloudAlbumMeta: {
    fontSize: 11,
    color: COLORS.inkSecondary,
    marginTop: 1,
  },
  scanCloudPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  scanCloudPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  divider: {
    height: 1,
    backgroundColor: '#F2EAE1',
  },
  inlineActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inlineLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  refreshChip: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadAlbumsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  loadAlbumsText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  albumScroll: {
    gap: 8,
    paddingRight: 6,
  },
  albumPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 220,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  albumPillSelected: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  albumPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink,
  },
  albumPillTextSelected: {
    color: COLORS.white,
  },
  sensitivityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.inkTertiary,
  },
  sensitivityPills: {
    flexDirection: 'row',
    gap: 6,
  },
  sensPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
  },
  sensPillActive: {
    backgroundColor: COLORS.primarySoft,
  },
  sensPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  sensPillTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  progressBox: {
    backgroundColor: '#FCF9F5',
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 7,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  progressTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
    flex: 1,
  },
  cancelLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.surfaceMuted,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: 4,
  },
  progressSub: {
    fontSize: 11,
    color: COLORS.inkSecondary,
  },
  localBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  scanLocalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceMuted,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  scanLocalText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
  },
  gallerySection: {
    gap: 10,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  emptySubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.inkSecondary,
    textAlign: 'center',
  },
  memoryList: {
    gap: 12,
  },
  memoryCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
    ...SHADOW,
  },
  memoryTop: {
    flexDirection: 'row',
    gap: 12,
  },
  memoryThumb: {
    width: 72,
    height: 72,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
  },
  memoryThumbFallback: {
    width: 72,
    height: 72,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memoryBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  matchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.emeraldSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  matchBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.emerald,
  },
  memoryMetaText: {
    fontSize: 11,
    color: COLORS.inkTertiary,
    flex: 1,
  },
  memorySummary: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.ink,
  },
  editSummaryInput: {
    backgroundColor: '#FCF9F5',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.sm,
    padding: 8,
    fontSize: 13,
    color: COLORS.ink,
    minHeight: 54,
  },
  editRow: {
    flexDirection: 'row',
    gap: 8,
  },
  saveTinyBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
  },
  saveTinyBtnText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
  },
  cancelTinyBtn: {
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
  },
  cancelTinyBtnText: {
    color: COLORS.inkSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  labelWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  sceneTag: {
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  sceneTagText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  memoryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  craftBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
  },
  craftBtnText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
  },
  iconSmallBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  privacyText: {
    fontSize: 11,
    color: COLORS.inkTertiary,
    textAlign: 'center',
  },
});
