import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useApp } from '../context/AppContext';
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
  LocalPhotoAlbum,
  PhotoScanProgress,
  ScannedPhotoMemory,
} from '../types';

interface PhotosScreenProps {
  onCraftFromPhoto: (memory: ScannedPhotoMemory) => void;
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

export function PhotosScreen({ onCraftFromPhoto }: PhotosScreenProps) {
  const {
    profile,
    photoMemories,
    updateProfile,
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
  const [filterPickedByFace, setFilterPickedByFace] = useState(true);
  const [threshold, setThreshold] = useState(62);
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<PhotoScanProgress | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const cancelRef = useRef(false);

  const wifeName = profile.wifeName.trim() || 'your wife';
  const cloudPhotosAppLabel =
    Platform.OS === 'android'
      ? 'Google Photos'
      : Platform.OS === 'ios'
        ? 'Apple Photos'
        : 'Photos App';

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
            `No local folders found. Tap "Browse ${cloudPhotosAppLabel} Albums" to select cloud albums directly.`
          );
        } else {
          setStatusBanner(
            `Loaded ${result.albums.length} device album${result.albums.length === 1 ? '' : 's'}. Pick an album below and tap Scan Album.`
          );
        }
      }
    } catch (error) {
      setStatusBanner(
        error instanceof Error
          ? `Could not load device albums: ${error.message}`
          : 'Could not load device albums. Try Browse Photos App above instead.'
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
    setStatusBanner('Preview reference profile ready — tap "Scan Album" below.');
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

  const handleBrowsePhotosApp = async () => {
    if (filterPickedByFace && !profile.profilePhotoUri) {
      setStatusBanner(
        `Choose a reference profile photo of ${wifeName} first (or turn off face matching to analyze any picked photos).`
      );
      return;
    }

    cancelRef.current = false;
    setScanning(true);
    setStatusBanner(null);

    try {
      await triggerLightHaptic();
      const existingIds = new Set(photoMemories.map((m) => m.assetId));
      const result = await pickAndAnalyzePhotosForSpouse({
        referencePhotoUri: profile.profilePhotoUri,
        matchThreshold: threshold,
        filterByFace: filterPickedByFace,
        existingAssetIds: existingIds,
        onProgress: setScanProgress,
        shouldCancel: () => cancelRef.current,
      });

      if (result.pickedCount === 0) return;

      if (result.matchedMemories.length > 0) {
        addScannedPhotoMemories(result.matchedMemories);
        await triggerSuccessHaptic();
        setStatusBanner(
          `Analyzed ${result.matchedMemories.length} of ${result.pickedCount} ${cloudPhotosAppLabel} photo${result.pickedCount === 1 ? '' : 's'} — ready to craft unique texts!`
        );
      } else {
        setStatusBanner(
          result.cancelled
            ? `Stopped after checking ${result.pickedCount} photos.`
            : `Checked ${result.pickedCount} photo${result.pickedCount === 1 ? '' : 's'} from ${cloudPhotosAppLabel} — none matched ${wifeName}'s face at current sensitivity. Try Relaxed sensitivity or toggle off face filtering for dedicated albums.`
        );
      }
    } catch (error) {
      setStatusBanner(
        error instanceof Error
          ? `Could not open ${cloudPhotosAppLabel}: ${error.message}`
          : `Could not open ${cloudPhotosAppLabel}. Please try again.`
      );
    } finally {
      setScanning(false);
    }
  };

  const handleScanSelectedAlbum = async () => {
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
            : `Scanned ${result.scannedCount} photos in "${album.title}" — no new matches found. Try Relaxed sensitivity or browse ${cloudPhotosAppLabel} albums above.`
        );
      }
    } catch (error) {
      setStatusBanner(
        error instanceof Error
          ? `Album scan error: ${error.message}`
          : 'Could not scan that album. Please try again.'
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
    >
      <View style={styles.header}>
        <Text style={styles.title}>Photo Memories</Text>
        <Text style={styles.subtitle}>
          Select albums from {cloudPhotosAppLabel} or scan local device folders
          privately on-device. Dearly identifies {wifeName} and analyzes what’s
          in each photo to craft unique texts.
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
              Used locally on your device to identify her in your albums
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

      {/* Step 2: Select Albums (Google Photos / Apple Photos + Local Device Folders) */}
      <View style={styles.card}>
        <View style={styles.stepHeader}>
          <View style={styles.stepBadge}>
            <Text style={styles.stepBadgeText}>2</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>
              Scan {cloudPhotosAppLabel} &amp; Device Albums
            </Text>
            <Text style={styles.cardSubtitle}>
              {Platform.OS === 'android'
                ? 'Opens Google Photos Collections & Albums or scans local folders'
                : Platform.OS === 'ios'
                  ? 'Opens Apple Photos Albums or scans your library directly'
                  : 'Browse albums or test with preview local albums'}
            </Text>
          </View>
        </View>

        {/* Primary Cloud / System Photos App Picker */}
        <Pressable
          onPress={handleBrowsePhotosApp}
          disabled={scanning}
          style={({ pressed }) => [
            styles.cloudPickerBtn,
            { opacity: scanning ? 0.65 : pressed ? 0.86 : 1 },
          ]}
        >
          {scanning ? (
            <ActivityIndicator size="small" color={COLORS.white} />
          ) : (
            <Ionicons name="albums" size={18} color={COLORS.white} />
          )}
          <Text style={styles.cloudPickerBtnText}>
            {scanning
              ? 'Analyzing Photos On-Device...'
              : `Browse ${cloudPhotosAppLabel} Albums`}
          </Text>
        </Pressable>

        {/* Face Filter Toggle + Sensitivity */}
        <View style={styles.filterToggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.filterToggleTitle}>
              Filter picked photos by {wifeName}’s face
            </Text>
            <Text style={styles.filterToggleSub}>
              Turn off if you already picked from a dedicated album of her
            </Text>
          </View>
          <Switch
            value={filterPickedByFace}
            onValueChange={setFilterPickedByFace}
            trackColor={{ false: COLORS.borderStrong, true: COLORS.primary }}
            thumbColor={COLORS.white}
          />
        </View>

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
                  : `Checking "${scanProgress.currentAlbum}" (${scanProgress.scanned}/${scanProgress.total})`}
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
          <Text style={styles.sectionLabel}>LOCAL DEVICE FOLDERS</Text>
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

            <Pressable
              onPress={handleScanSelectedAlbum}
              disabled={scanning}
              style={({ pressed }) => [
                styles.scanLocalBtn,
                { opacity: scanning ? 0.65 : pressed ? 0.85 : 1 },
              ]}
            >
              {scanning ? (
                <ActivityIndicator size="small" color={COLORS.ink} />
              ) : (
                <Ionicons name="scan-outline" size={16} color={COLORS.ink} />
              )}
              <Text style={styles.scanLocalText}>
                {scanning ? 'Scanning...' : 'Scan Selected Local Album'}
              </Text>
            </Pressable>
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
              Tap “Browse {cloudPhotosAppLabel} Albums” or load a local device
              folder above. Dearly identifies {wifeName} and analyzes what’s in
              each shot—all privately on your phone.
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
          100% on-device Vision &amp; Gemini Nano — no photos ever leave your phone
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
  cloudPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: RADIUS.md,
  },
  cloudPickerBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.white,
  },
  filterToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  filterToggleTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
  },
  filterToggleSub: {
    fontSize: 11,
    color: COLORS.inkSecondary,
    marginTop: 1,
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
  scanLocalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.surfaceMuted,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  scanLocalText: {
    fontSize: 13,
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
