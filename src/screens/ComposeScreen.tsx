import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EngineStatusPill } from '../components/EngineStatusPill';
import { MessageCard } from '../components/MessageCard';
import { useApp } from '../context/AppContext';
import {
  getOccasionMeta,
  LENGTH_OPTIONS,
  OCCASIONS,
  TONES,
  VAULT_CATEGORY_LABELS,
} from '../engine/promptBuilder';
import { computeHistoryDiversityStats } from '../engine/uniqueness';
import {
  copyTextMessage,
  openSmsComposer,
  sendMessageWithOptionalPhoto,
  triggerLightHaptic,
  triggerSuccessHaptic,
} from '../services/messaging';
import { useFluidTheme } from '../theme/ThemeContext';
import type { FluidTheme } from '../theme/fluidTheme';
import type {
  CloudPhotoProvider,
  LengthId,
  OccasionId,
  ToneId,
} from '../types';

interface ComposeScreenProps {
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onOpenPhotos: (provider?: CloudPhotoProvider) => void;
  prefilledContext?: string | null;
  onClearPrefilledContext?: () => void;
}

type HistoryFilter = 'all' | 'sent' | 'favorites';

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function ComposeScreen({
  onOpenSettings,
  onOpenProfile,
  onOpenPhotos,
  prefilledContext = null,
  onClearPrefilledContext,
}: ComposeScreenProps) {
  const {
    profile,
    vault,
    importantDates,
    photoMemories,
    selectedPhotoMemoryId,
    selectPhotoMemoryForCompose,
    history,
    aiStatus,
    currentDraft,
    isGenerating,
    generateDraft,
    updateDraftText,
    updateDraftPhoto,
    recordDraftUsage,
    toggleHistoryFavorite,
    deleteHistoryItem,
  } = useApp();

  const { theme } = useFluidTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [occasion, setOccasion] = useState<OccasionId>('thinking_of_you');
  const [tone, setTone] = useState<ToneId>('warm');
  const [length, setLength] = useState<LengthId>('medium');
  const [contextNote, setContextNote] = useState('');
  const [pinnedVaultId, setPinnedVaultId] = useState<string | null>(null);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [includePhoto, setIncludePhoto] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [historyQuery, setHistoryQuery] = useState('');
  const sessionAvoidRef = useRef<string[]>([]);

  useEffect(() => {
    if (prefilledContext) {
      setContextNote(prefilledContext);
      onClearPrefilledContext?.();
    }
  }, [prefilledContext, onClearPrefilledContext]);

  const selectedPhotoMemory = useMemo(
    () => photoMemories.find((m) => m.id === selectedPhotoMemoryId) ?? null,
    [photoMemories, selectedPhotoMemoryId]
  );

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
  };

  const handleSelectOccasion = (id: OccasionId) => {
    triggerLightHaptic();
    setOccasion(id);
    const meta = OCCASIONS.find((o) => o.id === id);
    if (meta) {
      setTone(meta.defaultTone);
    }
  };

  const handleGenerate = async (isRegenerate = false) => {
    await triggerLightHaptic();
    const avoidTexts = [...sessionAvoidRef.current];
    if (isRegenerate && currentDraft?.text) {
      avoidTexts.push(currentDraft.text);
    }

    const draft = await generateDraft({
      occasion,
      tone,
      length,
      contextNote: contextNote.trim() || undefined,
      pinnedVaultIds: pinnedVaultId ? [pinnedVaultId] : [],
      photoMemory: selectedPhotoMemory ?? undefined,
      avoidTexts,
    });

    if (draft.photoMemoryUri) {
      setIncludePhoto(true);
    }

    sessionAvoidRef.current = [draft.text, ...sessionAvoidRef.current].slice(0, 8);
    await triggerSuccessHaptic();
  };

  const handleAttachPhotoToDraft = async () => {
    if (!currentDraft) return;
    await triggerLightHaptic();

    if (photoMemories.length > 0 && !currentDraft.photoMemoryUri) {
      const nextMemory =
        photoMemories.find((m) => m.uri && !m.uri.startsWith('demo://')) ??
        photoMemories[0];
      if (nextMemory) {
        updateDraftPhoto(nextMemory.uri, nextMemory.sceneSummary, nextMemory.id);
        setIncludePhoto(true);
        showToast('Referenced photo attached.');
        return;
      }
    }

    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: false,
        quality: 0.9,
        ...(Platform.OS === 'android' ? { defaultTab: 'albums' as const } : {}),
      });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      updateDraftPhoto(
        res.assets[0].uri,
        currentDraft.photoMemorySummary ?? 'Selected photo from your library'
      );
      setIncludePhoto(true);
      showToast('Photo attached — ready to send with your text.');
    } catch {
      showToast('Could not open photo picker.');
    }
  };

  const handleSendSms = async () => {
    if (!currentDraft) return;
    const result = await sendMessageWithOptionalPhoto({
      channel: 'sms',
      text: currentDraft.text,
      phoneNumber: profile.phoneNumber,
      imageUri: currentDraft.photoMemoryUri,
      includePhoto,
    });
    recordDraftUsage(currentDraft, 'sms', true);
    showToast(
      result.attachedPhoto
        ? 'Opened Messages with text & photo (text also copied).'
        : result.opened
          ? 'Opened Messages with your note.'
          : 'Copied note — paste into Messages.'
    );
  };

  const handleSendWhatsApp = async () => {
    if (!currentDraft) return;
    const result = await sendMessageWithOptionalPhoto({
      channel: 'whatsapp',
      text: currentDraft.text,
      phoneNumber: profile.phoneNumber,
      imageUri: currentDraft.photoMemoryUri,
      includePhoto,
    });
    recordDraftUsage(currentDraft, 'whatsapp', true);
    showToast(
      result.attachedPhoto
        ? 'Opened WhatsApp with text & photo (text also copied).'
        : result.opened
          ? 'Opened WhatsApp with your note.'
          : 'Copied note — paste into WhatsApp.'
    );
  };

  const handleCopy = async () => {
    if (!currentDraft) return;
    const ok = await copyTextMessage(currentDraft.text);
    recordDraftUsage(currentDraft, 'copy', false);
    showToast(ok ? 'Copied to clipboard.' : 'Could not copy message.');
  };

  const handleShare = async () => {
    if (!currentDraft) return;
    const result = await sendMessageWithOptionalPhoto({
      channel: 'share',
      text: currentDraft.text,
      phoneNumber: profile.phoneNumber,
      imageUri: currentDraft.photoMemoryUri,
      includePhoto,
    });
    recordDraftUsage(currentDraft, 'share', true);
    showToast(
      result.attachedPhoto
        ? 'Sharing text & photo together.'
        : result.opened
          ? 'Opened Share sheet.'
          : 'Copied note to clipboard.'
    );
  };

  const wifeDisplay = profile.wifeName.trim() || 'Her';

  const historyStats = useMemo(
    () => computeHistoryDiversityStats(history),
    [history]
  );

  const filteredHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return history.filter((item) => {
      if (historyFilter === 'sent' && !item.sentAt) return false;
      if (historyFilter === 'favorites' && !item.isFavorite) return false;
      if (q && !item.text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [history, historyFilter, historyQuery]);

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Minimal Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.brand}>Happy Wife, Happy Life</Text>
            <Text style={styles.subtitle}>
              Fresh on-device text for {wifeDisplay}
            </Text>
          </View>

          <Pressable
            onPress={() => {
              triggerLightHaptic();
              setHistoryOpen(true);
            }}
            style={({ pressed }) => [
              styles.historyPill,
              { opacity: pressed ? 0.78 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Message history, ${history.length} saved`}
          >
            <Ionicons name="time-outline" size={18} color={theme.colors.ink} />
            {history.length > 0 && (
              <Text style={styles.historyPillText}>{history.length}</Text>
            )}
          </Pressable>
        </View>

        {toast && (
          <View style={styles.toast}>
            <Ionicons
              name="checkmark-circle"
              size={16}
              color={theme.colors.emerald}
            />
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        )}

        {/* Generated Message Card (top priority when present) */}
        {currentDraft && (
          <MessageCard
            draft={currentDraft}
            isGenerating={isGenerating}
            includePhoto={includePhoto}
            onToggleIncludePhoto={setIncludePhoto}
            onAttachPhoto={handleAttachPhotoToDraft}
            onChangeText={updateDraftText}
            onRegenerate={() => handleGenerate(true)}
            onSendSms={handleSendSms}
            onSendWhatsApp={handleSendWhatsApp}
            onCopy={handleCopy}
            onShare={handleShare}
          />
        )}

        {/* Primary Minimal Composer Card */}
        <View style={styles.card}>
          {/* Occasion Horizontal Pills */}
          <View style={styles.group}>
            <Text style={styles.label}>OCCASION</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.pillRow}
            >
              {OCCASIONS.map((item) => {
                const selected = item.id === occasion;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => handleSelectOccasion(item.id)}
                    style={[
                      styles.chip,
                      selected && styles.chipActive,
                    ]}
                  >
                    <Ionicons
                      name={item.icon as keyof typeof Ionicons.glyphMap}
                      size={16}
                      color={selected ? theme.colors.white : theme.colors.inkSecondary}
                    />
                    <Text
                      style={[
                        styles.chipText,
                        selected && styles.chipTextActive,
                      ]}
                    >
                      {item.shortLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Length Segmented Control (Pixel tonal pills vs iPhone iOS segmented track) */}
          <View style={styles.group}>
            <Text style={styles.label}>LENGTH</Text>
            <View style={styles.segmentTrack}>
              {LENGTH_OPTIONS.map((opt) => {
                const selected = opt.id === length;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => {
                      triggerLightHaptic();
                      setLength(opt.id);
                    }}
                    style={[
                      styles.segmentBtn,
                      selected && styles.segmentBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        selected && styles.segmentTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Single-Line Context Input */}
          <View style={styles.group}>
            <TextInput
              value={contextNote}
              onChangeText={setContextNote}
              placeholder="Note about today (optional)..."
              placeholderTextColor={theme.colors.inkTertiary}
              style={styles.input}
              returnKeyType="done"
            />
          </View>

          {/* Selected Photo Chip (if any) */}
          {selectedPhotoMemory && (
            <View style={styles.selectedPhotoChip}>
              {selectedPhotoMemory.uri &&
              !selectedPhotoMemory.uri.startsWith('demo://') ? (
                <Image
                  source={{ uri: selectedPhotoMemory.uri }}
                  style={styles.photoThumb}
                />
              ) : (
                <View style={styles.photoThumbPlaceholder}>
                  <Ionicons name="image" size={18} color={theme.colors.primary} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.selectedPhotoTitle} numberOfLines={1}>
                  Photo Attached · {selectedPhotoMemory.albumTitle}
                </Text>
                <Text style={styles.selectedPhotoSub} numberOfLines={1}>
                  {selectedPhotoMemory.sceneSummary}
                </Text>
              </View>
              <Pressable
                onPress={() => selectPhotoMemoryForCompose(null)}
                hitSlop={10}
                accessibilityLabel="Remove photo memory"
              >
                <Ionicons
                  name="close-circle"
                  size={20}
                  color={theme.colors.inkTertiary}
                />
              </Pressable>
            </View>
          )}

          {/* Supporting Quick Row: Tone/Vault Expander + Pick Photo */}
          <View style={styles.supportRow}>
            <Pressable
              onPress={() => {
                triggerLightHaptic();
                setShowMoreOptions((prev) => !prev);
              }}
              style={[
                styles.supportPill,
                showMoreOptions && styles.supportPillActive,
              ]}
            >
              <Ionicons
                name="options-outline"
                size={15}
                color={
                  showMoreOptions
                    ? theme.colors.onPrimarySoft
                    : theme.colors.inkSecondary
                }
              />
              <Text
                style={[
                  styles.supportPillText,
                  showMoreOptions && { color: theme.colors.onPrimarySoft },
                ]}
              >
                Tone &amp; Moments
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                triggerLightHaptic();
                onOpenPhotos();
              }}
              style={styles.supportPill}
            >
              <Ionicons
                name="images-outline"
                size={15}
                color={theme.colors.primary}
              />
              <Text style={[styles.supportPillText, { color: theme.colors.primary }]}>
                {photoMemories.length > 0
                  ? `Photos (${photoMemories.length})`
                  : 'Photo Albums'}
              </Text>
            </Pressable>
          </View>

          {/* Collapsible Tone, Vault & Photo Quick Picker */}
          {showMoreOptions && (
            <View style={styles.moreBox}>
              <View style={styles.group}>
                <Text style={styles.label}>TONE</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.pillRow}
                >
                  {TONES.map((item) => {
                    const selected = item.id === tone;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => {
                          triggerLightHaptic();
                          setTone(item.id);
                        }}
                        style={[
                          styles.smallChip,
                          selected && styles.smallChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.smallChipText,
                            selected && styles.smallChipTextActive,
                          ]}
                        >
                          {item.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              <View style={styles.group}>
                <View style={styles.rowBetween}>
                  <Text style={styles.label}>PIN A MOMENT OR DATE</Text>
                  <Pressable onPress={onOpenProfile} hitSlop={8}>
                    <Text style={styles.linkText}>Edit Her Profile</Text>
                  </Pressable>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.pillRow}
                >
                  <Pressable
                    onPress={() => setPinnedVaultId(null)}
                    style={[
                      styles.smallChip,
                      pinnedVaultId === null && styles.smallChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.smallChipText,
                        pinnedVaultId === null && styles.smallChipTextActive,
                      ]}
                    >
                      Auto-Fresh
                    </Text>
                  </Pressable>

                  {importantDates.slice(0, 3).map((d) => (
                    <Pressable
                      key={d.id}
                      onPress={() =>
                        setContextNote(`${d.label} (${d.date})${d.note ? ` — ${d.note}` : ''}`)
                      }
                      style={styles.smallChip}
                    >
                      <Ionicons
                        name="calendar-outline"
                        size={13}
                        color={theme.colors.primary}
                      />
                      <Text style={styles.smallChipText} numberOfLines={1}>
                        {d.label}
                      </Text>
                    </Pressable>
                  ))}

                  {vault.slice(0, 5).map((item) => {
                    const pinned = pinnedVaultId === item.id;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => setPinnedVaultId(pinned ? null : item.id)}
                        style={[
                          styles.smallChip,
                          pinned && styles.smallChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.smallChipText,
                            pinned && styles.smallChipTextActive,
                          ]}
                          numberOfLines={1}
                        >
                          {VAULT_CATEGORY_LABELS[item.category].singular}: {item.text}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              {photoMemories.length > 0 && !selectedPhotoMemory && (
                <View style={styles.group}>
                  <Text style={styles.label}>SCANNED PHOTOS</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.pillRow}
                  >
                    {photoMemories.slice(0, 5).map((mem) => (
                      <Pressable
                        key={mem.id}
                        onPress={() => selectPhotoMemoryForCompose(mem.id)}
                        style={styles.smallChip}
                      >
                        <Ionicons
                          name="image-outline"
                          size={13}
                          color={theme.colors.primary}
                        />
                        <Text style={styles.smallChipText} numberOfLines={1}>
                          {mem.sceneSummary}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              )}
            </View>
          )}

          {/* Primary Generate CTA */}
          <Pressable
            onPress={() => handleGenerate(false)}
            disabled={isGenerating}
            style={({ pressed }) => [
              styles.generateBtn,
              {
                backgroundColor: pressed
                  ? theme.colors.primaryPressed
                  : theme.colors.primary,
                opacity: isGenerating ? 0.72 : 1,
              },
            ]}
          >
            {isGenerating ? (
              <ActivityIndicator color={theme.colors.white} size="small" />
            ) : (
              <Ionicons name="sparkles" size={19} color={theme.colors.white} />
            )}
            <Text style={styles.generateBtnText}>
              {isGenerating
                ? 'Writing...'
                : currentDraft
                  ? `Write Another for ${wifeDisplay}`
                  : `Generate Text for ${wifeDisplay}`}
            </Text>
          </Pressable>
        </View>

        {/* Subtle Engine Footer */}
        <View style={styles.footerRow}>
          <EngineStatusPill status={aiStatus} onPress={onOpenSettings} />
          <Text style={styles.footerPrivacy}>100% On-Device</Text>
        </View>
      </ScrollView>

      {/* Supporting History Modal Sheet */}
      <Modal
        visible={historyOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setHistoryOpen(false)}
      >
        <SafeAreaView style={styles.modalWrap} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Message History</Text>
            <Pressable
              onPress={() => setHistoryOpen(false)}
              style={styles.modalCloseBtn}
              hitSlop={10}
            >
              <Ionicons name="close" size={20} color={theme.colors.ink} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.modalContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statVal}>{historyStats.sentCount}</Text>
                <Text style={styles.statLbl}>Sent</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={[styles.statVal, { color: theme.colors.emerald }]}>
                  {historyStats.averageUniqueness}%
                </Text>
                <Text style={styles.statLbl}>Freshness</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={[styles.statVal, { color: theme.colors.primary }]}>
                  {historyStats.uniqueOpeningsRatio}%
                </Text>
                <Text style={styles.statLbl}>Unique Openers</Text>
              </View>
            </View>

            <TextInput
              value={historyQuery}
              onChangeText={setHistoryQuery}
              placeholder="Search past texts..."
              placeholderTextColor={theme.colors.inkTertiary}
              style={styles.input}
            />

            <View style={styles.segmentTrack}>
              {(
                [
                  { id: 'all', label: `All (${history.length})` },
                  { id: 'sent', label: `Sent (${historyStats.sentCount})` },
                  {
                    id: 'favorites',
                    label: `Saved (${history.filter((h) => h.isFavorite).length})`,
                  },
                ] as const
              ).map((tab) => {
                const active = historyFilter === tab.id;
                return (
                  <Pressable
                    key={tab.id}
                    onPress={() => setHistoryFilter(tab.id)}
                    style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        active && styles.segmentTextActive,
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {filteredHistory.length === 0 ? (
              <View style={styles.emptyHistory}>
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={28}
                  color={theme.colors.inkTertiary}
                />
                <Text style={styles.emptyHistoryText}>
                  No saved texts yet. Every message you send or copy is tracked
                  locally so future notes stay fresh.
                </Text>
              </View>
            ) : (
              filteredHistory.map((item) => {
                const occ = getOccasionMeta(item.occasion);
                return (
                  <View key={item.id} style={styles.historyCard}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.historyMeta}>
                        {occ.shortLabel} · {formatShortDate(item.createdAt)} ·{' '}
                        {item.uniquenessScore}% fresh
                      </Text>
                      <View style={styles.historyIcons}>
                        <Pressable
                          onPress={() => toggleHistoryFavorite(item.id)}
                          hitSlop={8}
                        >
                          <Ionicons
                            name={item.isFavorite ? 'heart' : 'heart-outline'}
                            size={18}
                            color={
                              item.isFavorite
                                ? theme.colors.primary
                                : theme.colors.inkTertiary
                            }
                          />
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            copyTextMessage(item.text);
                            showToast('Copied past text.');
                          }}
                          hitSlop={8}
                        >
                          <Ionicons
                            name="copy-outline"
                            size={17}
                            color={theme.colors.inkSecondary}
                          />
                        </Pressable>
                        <Pressable
                          onPress={() =>
                            openSmsComposer(item.text, profile.phoneNumber)
                          }
                          hitSlop={8}
                        >
                          <Ionicons
                            name="send-outline"
                            size={17}
                            color={theme.colors.primary}
                          />
                        </Pressable>
                        <Pressable
                          onPress={() => deleteHistoryItem(item.id)}
                          hitSlop={8}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={17}
                            color={theme.colors.inkTertiary}
                          />
                        </Pressable>
                      </View>
                    </View>
                    <Text style={styles.historyBody}>{item.text}</Text>
                  </View>
                );
              })
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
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
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingHorizontal: 2,
    },
    brand: {
      fontFamily: fonts.display,
      fontSize: theme.isIPhone ? 21 : 20,
      fontWeight: '700',
      color: colors.ink,
      letterSpacing: theme.isIPhone ? -0.4 : -0.2,
    },
    subtitle: {
      fontFamily: fonts.body,
      fontSize: 13,
      color: colors.inkSecondary,
      marginTop: 2,
    },
    historyPill: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      minWidth: 42,
      minHeight: 42,
      paddingHorizontal: 11,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: theme.cardBorderWidth,
      borderColor: colors.border,
      ...theme.shadow,
    },
    historyPillText: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '700',
      color: colors.ink,
    },
    toast: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.emeraldSoft,
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderRadius: radius.md,
    },
    toastText: {
      flex: 1,
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '600',
      color: colors.emerald,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: 16,
      borderWidth: theme.cardBorderWidth,
      borderColor: colors.border,
      gap: 14,
      ...theme.shadow,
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
    pillRow: {
      gap: 8,
      paddingRight: 4,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 42,
      paddingHorizontal: 14,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceMuted,
    },
    chipActive: {
      backgroundColor: colors.primary,
    },
    chipText: {
      fontFamily: fonts.body,
      fontSize: 14,
      fontWeight: '600',
      color: colors.ink,
    },
    chipTextActive: {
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
      minHeight: 40,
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
    input: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.input,
      paddingHorizontal: 14,
      minHeight: 46,
      fontFamily: fonts.body,
      fontSize: 15,
      color: colors.ink,
    },
    selectedPhotoChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.primarySoft,
      borderRadius: radius.md,
      padding: 10,
    },
    photoThumb: {
      width: 42,
      height: 42,
      borderRadius: radius.sm,
    },
    photoThumbPlaceholder: {
      width: 42,
      height: 42,
      borderRadius: radius.sm,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    selectedPhotoTitle: {
      fontFamily: fonts.body,
      fontSize: 12,
      fontWeight: '700',
      color: colors.onPrimarySoft,
    },
    selectedPhotoSub: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.inkSecondary,
      marginTop: 1,
    },
    supportRow: {
      flexDirection: 'row',
      gap: 8,
    },
    supportPill: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderRadius: radius.button,
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 10,
    },
    supportPillActive: {
      backgroundColor: colors.primarySoft,
    },
    supportPillText: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '700',
      color: colors.inkSecondary,
    },
    moreBox: {
      gap: 12,
      paddingTop: 4,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.hairline,
    },
    smallChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      maxWidth: 210,
      minHeight: 38,
      paddingHorizontal: 13,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceMuted,
    },
    smallChipActive: {
      backgroundColor: colors.primarySoft,
    },
    smallChipText: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '600',
      color: colors.inkSecondary,
    },
    smallChipTextActive: {
      color: colors.onPrimarySoft,
      fontWeight: '700',
    },
    rowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    linkText: {
      fontFamily: fonts.body,
      fontSize: 12,
      fontWeight: '700',
      color: theme.isIPhone ? colors.accentBlue : colors.primary,
    },
    generateBtn: {
      minHeight: 54,
      borderRadius: radius.button,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 9,
      paddingHorizontal: 20,
      ...theme.floatingShadow,
    },
    generateBtnText: {
      fontFamily: fonts.body,
      fontSize: 16,
      fontWeight: '700',
      color: colors.white,
    },
    footerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 4,
    },
    footerPrivacy: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.inkTertiary,
      fontWeight: '600',
    },
    modalWrap: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    modalTitle: {
      fontFamily: fonts.display,
      fontSize: 20,
      fontWeight: '700',
      color: colors.ink,
    },
    modalCloseBtn: {
      width: 38,
      height: 38,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modalContent: {
      padding: 16,
      gap: 12,
      paddingBottom: 32,
    },
    statsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    statCard: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      paddingVertical: 12,
      alignItems: 'center',
      borderWidth: theme.cardBorderWidth,
      borderColor: colors.border,
    },
    statVal: {
      fontFamily: fonts.display,
      fontSize: 20,
      fontWeight: '700',
      color: colors.ink,
    },
    statLbl: {
      fontFamily: fonts.body,
      fontSize: 11,
      color: colors.inkSecondary,
      marginTop: 2,
    },
    emptyHistory: {
      alignItems: 'center',
      padding: 28,
      gap: 10,
    },
    emptyHistoryText: {
      fontFamily: fonts.body,
      fontSize: 14,
      lineHeight: 20,
      textAlign: 'center',
      color: colors.inkSecondary,
    },
    historyCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      padding: 14,
      gap: 8,
      borderWidth: theme.cardBorderWidth,
      borderColor: colors.border,
    },
    historyMeta: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.inkTertiary,
      fontWeight: '600',
      flex: 1,
    },
    historyIcons: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    historyBody: {
      fontFamily: fonts.message,
      fontSize: 15,
      lineHeight: 22,
      color: colors.ink,
    },
  });
}
