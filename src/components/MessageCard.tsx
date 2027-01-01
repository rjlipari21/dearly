import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { VAULT_CATEGORY_LABELS } from '../engine/promptBuilder';
import { COLORS, FONTS, RADIUS, SHADOW } from '../theme/tokens';
import type { GeneratedDraft } from '../types';

interface MessageCardProps {
  draft: GeneratedDraft;
  isSavedFavorite: boolean;
  isGenerating: boolean;
  includePhoto: boolean;
  onToggleIncludePhoto: (next: boolean) => void;
  onAttachPhoto: () => void;
  onChangeText: (nextText: string) => void;
  onSendSms: () => void;
  onSendWhatsApp: () => void;
  onCopy: () => void;
  onShare: () => void;
  onRegenerate: () => void;
  onToggleFavorite: () => void;
}

export function MessageCard({
  draft,
  isSavedFavorite,
  isGenerating,
  includePhoto,
  onToggleIncludePhoto,
  onAttachPhoto,
  onChangeText,
  onSendSms,
  onSendWhatsApp,
  onCopy,
  onShare,
  onRegenerate,
  onToggleFavorite,
}: MessageCardProps) {
  const [editing, setEditing] = useState(false);

  const hasPhotoReference = Boolean(draft.photoMemoryUri || draft.photoMemorySummary);
  const isRealImage = Boolean(
    draft.photoMemoryUri && !draft.photoMemoryUri.startsWith('demo://')
  );
  const sendingWithPhoto = Boolean(includePhoto && draft.photoMemoryUri);

  const engineLabel =
    draft.engine === 'apple-intelligence'
      ? 'Apple Intelligence'
      : draft.engine === 'gemini-nano'
        ? 'Gemini Nano'
        : draft.engine === 'chrome-builtin-ai'
          ? 'Chrome AI'
          : 'Local Craft Engine';

  const scoreColor =
    draft.uniqueness.score >= 80
      ? COLORS.emerald
      : draft.uniqueness.score >= 65
        ? COLORS.amber
        : COLORS.danger;

  const scoreBg =
    draft.uniqueness.score >= 80
      ? COLORS.emeraldSoft
      : draft.uniqueness.score >= 65
        ? COLORS.amberSoft
        : COLORS.dangerSoft;

  return (
    <View style={styles.card}>
      {/* Top Meta Row */}
      <View style={styles.metaRow}>
        <View style={[styles.scoreBadge, { backgroundColor: scoreBg }]}>
          <Ionicons name="shield-checkmark" size={13} color={scoreColor} />
          <Text style={[styles.scoreText, { color: scoreColor }]}>
            {draft.uniqueness.score}% Unique
          </Text>
        </View>

        <View style={styles.rightMeta}>
          <Text style={styles.angleLabel} numberOfLines={1}>
            {draft.angleLabel}
          </Text>
          <Pressable
            onPress={onToggleFavorite}
            hitSlop={8}
            accessibilityLabel="Save note as favorite"
          >
            <Ionicons
              name={isSavedFavorite ? 'heart' : 'heart-outline'}
              size={20}
              color={isSavedFavorite ? COLORS.primary : COLORS.inkTertiary}
            />
          </Pressable>
        </View>
      </View>

      {/* Main Message Body */}
      <View style={styles.quoteContainer}>
        {editing ? (
          <TextInput
            value={draft.text}
            onChangeText={onChangeText}
            multiline
            autoFocus
            onBlur={() => setEditing(false)}
            style={styles.messageInput}
            placeholder="Write your note..."
            placeholderTextColor={COLORS.inkTertiary}
          />
        ) : (
          <Pressable onPress={() => setEditing(true)}>
            <Text style={styles.messageText}>{draft.text}</Text>
            <View style={styles.tapToEditHint}>
              <Ionicons name="create-outline" size={12} color={COLORS.inkTertiary} />
              <Text style={styles.tapToEditText}>Tap message to personalize</Text>
            </View>
          </Pressable>
        )}
      </View>

      {/* Referenced Photo Preview + Insert Image Toggle */}
      {hasPhotoReference ? (
        <View style={styles.photoAttachCard}>
          <View style={styles.photoTopRow}>
            {isRealImage && draft.photoMemoryUri ? (
              <Image
                source={{ uri: draft.photoMemoryUri }}
                style={styles.photoThumb}
              />
            ) : (
              <View style={styles.photoThumbFallback}>
                <Ionicons name="image" size={22} color={COLORS.primary} />
              </View>
            )}
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.photoTitle}>Referenced Photo</Text>
              <Text style={styles.photoBoxText} numberOfLines={2}>
                {draft.photoMemorySummary ?? 'Attached photo from your library'}
              </Text>
            </View>
            <Pressable
              onPress={onAttachPhoto}
              style={styles.swapPhotoBtn}
              accessibilityLabel="Change attached photo"
            >
              <Ionicons name="swap-horizontal-outline" size={15} color={COLORS.primary} />
            </Pressable>
          </View>

          <View style={styles.insertToggleRow}>
            <View style={styles.insertToggleLabelWrap}>
              <Ionicons
                name={sendingWithPhoto ? 'attach' : 'document-text-outline'}
                size={15}
                color={sendingWithPhoto ? COLORS.primary : COLORS.inkTertiary}
              />
              <Text style={styles.insertToggleText}>
                Insert photo when sending text
              </Text>
            </View>
            <Switch
              value={includePhoto}
              onValueChange={onToggleIncludePhoto}
              trackColor={{ false: COLORS.borderStrong, true: COLORS.primary }}
              thumbColor={COLORS.white}
            />
          </View>
        </View>
      ) : (
        <Pressable
          onPress={onAttachPhoto}
          style={({ pressed }) => [
            styles.attachEmptyRow,
            { opacity: pressed ? 0.78 : 1 },
          ]}
        >
          <Ionicons name="image-outline" size={15} color={COLORS.primary} />
          <Text style={styles.attachEmptyText}>
            Insert a photo to send with this text (optional)
          </Text>
          <Ionicons name="add-circle-outline" size={16} color={COLORS.primary} />
        </Pressable>
      )}

      {/* Woven Vault Context Chips */}
      {draft.usedVaultItems.length > 0 && (
        <View style={styles.vaultRow}>
          <Ionicons name="sparkles" size={12} color={COLORS.primary} />
          <Text style={styles.vaultLabel}>Woven in:</Text>
          <View style={styles.vaultChips}>
            {draft.usedVaultItems.map((item) => (
              <View key={item.id} style={styles.vaultChip}>
                <Text style={styles.vaultChipText} numberOfLines={1}>
                  {VAULT_CATEGORY_LABELS[item.category].singular}: {item.text}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Primary Delivery Actions */}
      <View style={styles.actionRow}>
        <Pressable
          onPress={onSendSms}
          style={({ pressed }) => [
            styles.primaryAction,
            { opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Ionicons
            name={sendingWithPhoto ? 'images' : 'chatbubble-ellipses'}
            size={15}
            color={COLORS.white}
          />
          <Text style={styles.primaryActionText} numberOfLines={1}>
            {sendingWithPhoto ? 'Text + Photo' : 'Text Her'}
          </Text>
        </Pressable>

        <Pressable
          onPress={onSendWhatsApp}
          style={({ pressed }) => [
            styles.secondaryAction,
            { opacity: pressed ? 0.78 : 1 },
          ]}
        >
          <Ionicons name="logo-whatsapp" size={15} color="#1E874B" />
          <Text style={styles.secondaryActionText} numberOfLines={1}>
            WhatsApp
          </Text>
        </Pressable>

        <Pressable
          onPress={onCopy}
          style={({ pressed }) => [
            styles.iconAction,
            { opacity: pressed ? 0.75 : 1 },
          ]}
          accessibilityLabel="Copy text"
        >
          <Ionicons name="copy-outline" size={16} color={COLORS.ink} />
        </Pressable>

        <Pressable
          onPress={onShare}
          style={({ pressed }) => [
            styles.iconAction,
            { opacity: pressed ? 0.75 : 1 },
          ]}
          accessibilityLabel="Share text"
        >
          <Ionicons name="share-outline" size={16} color={COLORS.ink} />
        </Pressable>
      </View>

      {/* Footer: Engine + Regenerate */}
      <View style={styles.footerRow}>
        <Text style={styles.engineFoot}>
          {engineLabel} · {draft.latencyMs}ms
          {draft.attempts > 1 ? ` · ${draft.attempts} passes for freshness` : ''}
        </Text>

        <Pressable
          onPress={onRegenerate}
          disabled={isGenerating}
          style={({ pressed }) => [
            styles.refreshBtn,
            { opacity: pressed || isGenerating ? 0.6 : 1 },
          ]}
        >
          <Ionicons name="refresh" size={14} color={COLORS.primary} />
          <Text style={styles.refreshText}>
            {isGenerating ? 'Crafting...' : 'Another Take'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 14,
    ...SHADOW,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  scoreBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  scoreText: {
    fontSize: 12,
    fontWeight: '700',
  },
  rightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  angleLabel: {
    fontSize: 12,
    color: COLORS.inkTertiary,
    fontWeight: '500',
  },
  quoteContainer: {
    backgroundColor: '#FDFBF8',
    borderRadius: RADIUS.md,
    padding: 16,
    borderWidth: 1,
    borderColor: '#EFE6DC',
  },
  messageText: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    lineHeight: 27,
    color: COLORS.ink,
  },
  messageInput: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    lineHeight: 27,
    color: COLORS.ink,
    minHeight: 84,
    textAlignVertical: 'top',
  },
  tapToEditHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 10,
  },
  tapToEditText: {
    fontSize: 11,
    color: COLORS.inkTertiary,
  },
  photoAttachCard: {
    backgroundColor: '#FCF6F0',
    borderWidth: 1,
    borderColor: '#EADAD0',
    borderRadius: RADIUS.md,
    padding: 11,
    gap: 10,
  },
  photoTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  photoThumb: {
    width: 54,
    height: 54,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceMuted,
  },
  photoThumbFallback: {
    width: 54,
    height: 54,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  photoBoxText: {
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.inkSecondary,
  },
  swapPhotoBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insertToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#EFE1D7',
  },
  insertToggleLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  insertToggleText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink,
  },
  attachEmptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FCF9F5',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  attachEmptyText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.inkSecondary,
  },
  vaultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  vaultLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  vaultChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
  },
  vaultChip: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    maxWidth: '100%',
  },
  vaultChipText: {
    fontSize: 11,
    color: COLORS.primary,
    fontWeight: '500',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  primaryAction: {
    flex: 1.35,
    backgroundColor: COLORS.primary,
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  primaryActionText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
  },
  secondaryAction: {
    flex: 1,
    backgroundColor: COLORS.surfaceMuted,
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  secondaryActionText: {
    color: COLORS.ink,
    fontSize: 12,
    fontWeight: '600',
  },
  iconAction: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F2EAE1',
  },
  engineFoot: {
    fontSize: 11,
    color: COLORS.inkTertiary,
    flex: 1,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  refreshText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
});
