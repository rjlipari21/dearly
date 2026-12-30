import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { EngineStatusPill } from '../components/EngineStatusPill';
import { MessageCard } from '../components/MessageCard';
import { useApp } from '../context/AppContext';
import {
  LENGTH_OPTIONS,
  OCCASIONS,
  TONES,
  VAULT_CATEGORY_LABELS,
} from '../engine/promptBuilder';
import {
  copyTextMessage,
  openSmsComposer,
  openWhatsAppComposer,
  shareTextMessage,
  triggerLightHaptic,
} from '../services/messaging';
import { COLORS, FONTS, RADIUS, SHADOW } from '../theme/tokens';
import type { LengthId, OccasionId, ToneId } from '../types';

interface ComposeScreenProps {
  onOpenAIStatus: () => void;
  onOpenVault: () => void;
  onOpenPhotos: () => void;
}

export function ComposeScreen({
  onOpenAIStatus,
  onOpenVault,
  onOpenPhotos,
}: ComposeScreenProps) {
  const {
    profile,
    vault,
    photoMemories,
    selectedPhotoMemoryId,
    selectPhotoMemoryForCompose,
    history,
    aiStatus,
    currentDraft,
    isGenerating,
    generateDraft,
    updateDraftText,
    recordDraftUsage,
    toggleHistoryFavorite,
  } = useApp();

  const [occasion, setOccasion] = useState<OccasionId>('thinking_of_you');
  const [tone, setTone] = useState<ToneId>('warm');
  const [length, setLength] = useState<LengthId>('medium');
  const [contextNote, setContextNote] = useState('');
  const [pinnedVaultId, setPinnedVaultId] = useState<string | null>(null);
  const [sessionAvoidTexts, setSessionAvoidTexts] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const selectedPhotoMemory = useMemo(
    () => photoMemories.find((m) => m.id === selectedPhotoMemoryId) ?? null,
    [photoMemories, selectedPhotoMemoryId]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const currentHistoryMatch = useMemo(
    () => (currentDraft ? history.find((h) => h.id === currentDraft.id) : undefined),
    [currentDraft, history]
  );

  const handleSelectOccasion = (nextOccasion: OccasionId, defaultTone: ToneId) => {
    triggerLightHaptic();
    setOccasion(nextOccasion);
    setTone(defaultTone);
  };

  const handleGenerate = async (isRegenerate = false) => {
    await triggerLightHaptic();
    const avoidList =
      isRegenerate && currentDraft
        ? [...sessionAvoidTexts, currentDraft.text].slice(-8)
        : sessionAvoidTexts.slice(-4);

    const draft = await generateDraft({
      occasion,
      tone,
      length,
      contextNote,
      pinnedVaultIds: pinnedVaultId ? [pinnedVaultId] : [],
      photoMemory: selectedPhotoMemory ?? undefined,
      avoidTexts: avoidList,
    });

    setSessionAvoidTexts((prev) => [...prev, draft.text].slice(-8));
  };

  const handleSendSms = async () => {
    if (!currentDraft) return;
    recordDraftUsage(currentDraft, 'sms', true);
    const res = await openSmsComposer(currentDraft.text, profile.phoneNumber);
    showToast(
      res.opened
        ? 'Opened Messages & logged to Uniqueness Tracker'
        : 'Copied to clipboard & logged to Uniqueness Tracker'
    );
  };

  const handleSendWhatsApp = async () => {
    if (!currentDraft) return;
    recordDraftUsage(currentDraft, 'whatsapp', true);
    const res = await openWhatsAppComposer(currentDraft.text, profile.phoneNumber);
    showToast(
      res.opened
        ? 'Opened WhatsApp & logged to Uniqueness Tracker'
        : 'Copied to clipboard & logged to Uniqueness Tracker'
    );
  };

  const handleCopy = async () => {
    if (!currentDraft) return;
    await copyTextMessage(currentDraft.text);
    recordDraftUsage(currentDraft, 'copy', true);
    showToast('Copied & saved to Uniqueness Tracker');
  };

  const handleShare = async () => {
    if (!currentDraft) return;
    recordDraftUsage(currentDraft, 'share', true);
    await shareTextMessage(currentDraft.text);
    showToast('Ready to share & logged as unique');
  };

  const handleToggleFavorite = () => {
    if (!currentDraft) return;
    if (!currentHistoryMatch) {
      const saved = recordDraftUsage(currentDraft, 'copy', false);
      toggleHistoryFavorite(saved.id);
      showToast('Saved to Favorites');
    } else {
      toggleHistoryFavorite(currentHistoryMatch.id);
    }
  };

  const displayName = profile.wifeName.trim() || 'Your Wife';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* Masthead */}
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>Dearly</Text>
          <Text style={styles.subtitle}>
            Unique on-device notes for {displayName}
          </Text>
        </View>
        <EngineStatusPill status={aiStatus} onPress={onOpenAIStatus} />
      </View>

      {/* Feedback Toast */}
      {toast && (
        <View style={styles.toast}>
          <Ionicons name="checkmark-circle" size={16} color={COLORS.emerald} />
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      )}

      {/* Result Card (appears right near the top once generated) */}
      {currentDraft && (
        <MessageCard
          draft={currentDraft}
          isSavedFavorite={Boolean(currentHistoryMatch?.isFavorite)}
          isGenerating={isGenerating}
          onChangeText={updateDraftText}
          onSendSms={handleSendSms}
          onSendWhatsApp={handleSendWhatsApp}
          onCopy={handleCopy}
          onShare={handleShare}
          onRegenerate={() => handleGenerate(true)}
          onToggleFavorite={handleToggleFavorite}
        />
      )}

      {/* Occasion Picker */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>OCCASION</Text>
        <View style={styles.occasionGrid}>
          {OCCASIONS.map((item) => {
            const selected = item.id === occasion;
            return (
              <Pressable
                key={item.id}
                onPress={() => handleSelectOccasion(item.id, item.defaultTone)}
                style={({ pressed }) => [
                  styles.occasionChip,
                  selected && styles.occasionChipSelected,
                  { opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Ionicons
                  name={item.icon as keyof typeof Ionicons.glyphMap}
                  size={15}
                  color={selected ? COLORS.white : item.accent}
                />
                <Text
                  style={[
                    styles.occasionText,
                    selected && styles.occasionTextSelected,
                  ]}
                >
                  {item.shortLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Tone + Length Controls */}
      <View style={styles.controlCard}>
        <View style={styles.controlGroup}>
          <Text style={styles.sectionLabel}>TONE</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalPills}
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
                  style={[styles.tonePill, selected && styles.tonePillSelected]}
                >
                  <Text
                    style={[
                      styles.toneText,
                      selected && styles.toneTextSelected,
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.divider} />

        <View style={styles.controlGroup}>
          <Text style={styles.sectionLabel}>LENGTH</Text>
          <View style={styles.segmentedControl}>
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
                    styles.segmentItem,
                    selected && styles.segmentItemSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      selected && styles.segmentTextSelected,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.divider} />

        {/* Optional Context Note */}
        <View style={styles.controlGroup}>
          <Text style={styles.sectionLabel}>WHAT'S HAPPENING TODAY? (OPTIONAL)</Text>
          <TextInput
            value={contextNote}
            onChangeText={setContextNote}
            placeholder={`e.g., big presentation at 2pm, rainy afternoon, she nailed dinner...`}
            placeholderTextColor={COLORS.inkTertiary}
            style={styles.contextInput}
            returnKeyType="done"
          />
        </View>

        {/* Optional Pin from Personalization Vault */}
        <View style={styles.controlGroup}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionLabel}>PERSONALIZATION VAULT</Text>
            <Pressable onPress={onOpenVault}>
              <Text style={styles.inlineLink}>Edit Vault ({vault.length})</Text>
            </Pressable>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalPills}
          >
            <Pressable
              onPress={() => setPinnedVaultId(null)}
              style={[
                styles.vaultPinPill,
                pinnedVaultId === null && styles.vaultPinPillSelected,
              ]}
            >
              <Ionicons
                name="shuffle-outline"
                size={13}
                color={pinnedVaultId === null ? COLORS.primary : COLORS.inkSecondary}
              />
              <Text
                style={[
                  styles.vaultPinText,
                  pinnedVaultId === null && styles.vaultPinTextSelected,
                ]}
              >
                Auto-Rotate Fresh
              </Text>
            </Pressable>

            {vault.slice(0, 6).map((item) => {
              const pinned = pinnedVaultId === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setPinnedVaultId(pinned ? null : item.id)}
                  style={[
                    styles.vaultPinPill,
                    pinned && styles.vaultPinPillSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.vaultPinText,
                      pinned && styles.vaultPinTextSelected,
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

        <View style={styles.divider} />

        {/* Photo Memory Inspiration */}
        <View style={styles.controlGroup}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionLabel}>PHOTO MEMORY INSPIRATION</Text>
            <Pressable onPress={onOpenPhotos}>
              <Text style={styles.inlineLink}>
                {photoMemories.length > 0
                  ? `Photos (${photoMemories.length})`
                  : 'Scan Albums'}
              </Text>
            </Pressable>
          </View>

          {selectedPhotoMemory ? (
            <View style={styles.selectedPhotoBanner}>
              <Ionicons name="images" size={16} color={COLORS.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.selectedPhotoTitle} numberOfLines={1}>
                  {selectedPhotoMemory.albumTitle} · {selectedPhotoMemory.matchConfidence}% match
                </Text>
                <Text style={styles.selectedPhotoSummary} numberOfLines={2}>
                  {selectedPhotoMemory.sceneSummary}
                </Text>
              </View>
              <Pressable
                onPress={() => selectPhotoMemoryForCompose(null)}
                hitSlop={8}
                accessibilityLabel="Clear selected photo memory"
              >
                <Ionicons name="close-circle" size={18} color={COLORS.inkTertiary} />
              </Pressable>
            </View>
          ) : photoMemories.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalPills}
            >
              {photoMemories.slice(0, 6).map((mem) => (
                <Pressable
                  key={mem.id}
                  onPress={() => selectPhotoMemoryForCompose(mem.id)}
                  style={styles.vaultPinPill}
                >
                  <Ionicons name="image-outline" size={13} color={COLORS.primary} />
                  <Text style={styles.vaultPinText} numberOfLines={1}>
                    {mem.sceneSummary}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <Pressable onPress={onOpenPhotos} style={styles.photoPromptRow}>
              <Ionicons name="scan-outline" size={15} color={COLORS.primary} />
              <Text style={styles.photoPromptText}>
                Scan local albums with {displayName}’s profile photo to craft texts from real moments
              </Text>
              <Ionicons name="chevron-forward" size={15} color={COLORS.inkTertiary} />
            </Pressable>
          )}
        </View>
      </View>

      {/* Main CTA */}
      <Pressable
        onPress={() => handleGenerate(false)}
        disabled={isGenerating}
        style={({ pressed }) => [
          styles.generateButton,
          {
            backgroundColor: pressed ? COLORS.primaryPressed : COLORS.primary,
            opacity: isGenerating ? 0.82 : 1,
          },
        ]}
      >
        {isGenerating ? (
          <>
            <ActivityIndicator color={COLORS.white} size="small" />
            <Text style={styles.generateButtonText}>
              Crafting a fresh note on-device...
            </Text>
          </>
        ) : (
          <>
            <Ionicons name="sparkles" size={19} color={COLORS.white} />
            <Text style={styles.generateButtonText}>
              {currentDraft
                ? `Generate Another Unique Text`
                : `Generate Unique Text for ${displayName}`}
            </Text>
          </>
        )}
      </Pressable>

      {/* Privacy & Uniqueness reassurance */}
      <View style={styles.privacyFoot}>
        <Ionicons name="lock-closed-outline" size={13} color={COLORS.inkTertiary} />
        <Text style={styles.privacyText}>
          100% on-device · Checked against {history.length} previous{' '}
          {history.length === 1 ? 'note' : 'notes'} to prevent repeats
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
    gap: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  brand: {
    fontFamily: FONTS.serif,
    fontSize: 30,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.inkSecondary,
    marginTop: 2,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.emeraldSoft,
    borderWidth: 1,
    borderColor: '#C5E4D8',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
  },
  toastText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.emerald,
    flex: 1,
  },
  section: {
    gap: 10,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: COLORS.inkTertiary,
  },
  occasionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  occasionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  occasionChipSelected: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  occasionText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.ink,
  },
  occasionTextSelected: {
    color: COLORS.white,
  },
  controlCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 14,
    ...SHADOW,
  },
  controlGroup: {
    gap: 9,
  },
  divider: {
    height: 1,
    backgroundColor: '#F2EAE1',
  },
  horizontalPills: {
    gap: 7,
    paddingRight: 8,
  },
  tonePill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tonePillSelected: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  toneText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  toneTextSelected: {
    color: COLORS.primary,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    padding: 4,
    borderRadius: RADIUS.md,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  segmentItemSelected: {
    backgroundColor: COLORS.surface,
    ...SHADOW,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  segmentTextSelected: {
    color: COLORS.ink,
    fontWeight: '700',
  },
  contextInput: {
    backgroundColor: '#FCF9F5',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    color: COLORS.ink,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inlineLink: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  vaultPinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: 210,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  vaultPinPillSelected: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  vaultPinText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.inkSecondary,
  },
  vaultPinTextSelected: {
    color: COLORS.primary,
    fontWeight: '600',
  },
  generateButton: {
    borderRadius: RADIUS.lg,
    paddingVertical: 16,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    ...SHADOW,
  },
  generateButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  privacyFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  privacyText: {
    fontSize: 12,
    color: COLORS.inkTertiary,
  },
  selectedPhotoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: '#E9C5CC',
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  selectedPhotoTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  selectedPhotoSummary: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.ink,
    marginTop: 2,
  },
  photoPromptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FCF9F5',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  photoPromptText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.inkSecondary,
  },
});
