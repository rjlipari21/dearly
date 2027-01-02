import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFluidTheme } from '../theme/ThemeContext';
import type { FluidTheme } from '../theme/fluidTheme';
import type { GeneratedDraft } from '../types';

interface MessageCardProps {
  draft: GeneratedDraft;
  isGenerating: boolean;
  includePhoto: boolean;
  onToggleIncludePhoto: (value: boolean) => void;
  onAttachPhoto: () => void;
  onChangeText: (text: string) => void;
  onRegenerate: () => void;
  onSendSms: () => void;
  onSendWhatsApp: () => void;
  onCopy: () => void;
  onShare: () => void;
}

export function MessageCard({
  draft,
  isGenerating,
  includePhoto,
  onToggleIncludePhoto,
  onAttachPhoto,
  onChangeText,
  onRegenerate,
  onSendSms,
  onSendWhatsApp,
  onCopy,
  onShare,
}: MessageCardProps) {
  const { theme } = useFluidTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [isEditing, setIsEditing] = useState(false);

  const hasPhoto = Boolean(draft.photoMemoryUri);
  const isRealImage = Boolean(
    draft.photoMemoryUri && !draft.photoMemoryUri.startsWith('demo://')
  );
  const sendingWithPhoto = hasPhoto && includePhoto;

  const scoreColor =
    draft.uniqueness.score >= 82
      ? theme.colors.emerald
      : draft.uniqueness.score >= 68
        ? theme.colors.amber
        : theme.colors.danger;

  const scoreBg =
    draft.uniqueness.score >= 82
      ? theme.colors.emeraldSoft
      : draft.uniqueness.score >= 68
        ? theme.colors.amberSoft
        : theme.colors.dangerSoft;

  return (
    <View style={styles.card}>
      {/* Top Meta Row */}
      <View style={styles.metaRow}>
        <View style={[styles.scoreBadge, { backgroundColor: scoreBg }]}>
          <Ionicons name="sparkles" size={12} color={scoreColor} />
          <Text style={[styles.scoreText, { color: scoreColor }]}>
            {draft.uniqueness.score}% Fresh
          </Text>
        </View>

        <Pressable
          onPress={() => setIsEditing((prev) => !prev)}
          style={styles.editChip}
          hitSlop={8}
        >
          <Ionicons
            name={isEditing ? 'checkmark-circle' : 'create-outline'}
            size={15}
            color={theme.colors.primary}
          />
          <Text style={styles.editChipText}>{isEditing ? 'Done' : 'Edit'}</Text>
        </Pressable>
      </View>

      {/* Message Body */}
      <View style={styles.quoteBox}>
        {isEditing ? (
          <TextInput
            value={draft.text}
            onChangeText={onChangeText}
            multiline
            autoFocus
            style={styles.messageInput}
            placeholder="Edit your message..."
            placeholderTextColor={theme.colors.inkTertiary}
          />
        ) : (
          <Pressable onPress={() => setIsEditing(true)}>
            <Text style={styles.messageText}>{draft.text}</Text>
          </Pressable>
        )}
      </View>

      {/* Referenced / Attached Photo Option */}
      {hasPhoto ? (
        <View style={styles.photoCard}>
          <View style={styles.photoTopRow}>
            {isRealImage ? (
              <Image
                source={{ uri: draft.photoMemoryUri }}
                style={styles.photoThumb}
              />
            ) : (
              <View style={styles.photoThumbFallback}>
                <Ionicons name="image" size={20} color={theme.colors.primary} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.photoLabel}>REFERENCED PHOTO</Text>
              <Text style={styles.photoSummary} numberOfLines={2}>
                {draft.photoMemorySummary || 'Attached photo'}
              </Text>
            </View>
            <Pressable
              onPress={onAttachPhoto}
              hitSlop={8}
              style={styles.swapBtn}
              accessibilityLabel="Change attached photo"
            >
              <Ionicons name="swap-horizontal" size={16} color={theme.colors.ink} />
            </Pressable>
          </View>

          <View style={styles.photoToggleRow}>
            <Text style={styles.photoToggleTitle}>Insert photo when sending</Text>
            <Switch
              value={includePhoto}
              onValueChange={onToggleIncludePhoto}
              trackColor={{
                false: theme.colors.borderStrong,
                true: theme.colors.primary,
              }}
              thumbColor={theme.colors.white}
            />
          </View>
        </View>
      ) : (
        <Pressable
          onPress={onAttachPhoto}
          style={({ pressed }) => [
            styles.attachRow,
            { opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <Ionicons name="image-outline" size={17} color={theme.colors.primary} />
          <Text style={styles.attachRowText}>Insert a photo with this text</Text>
          <Ionicons name="add-circle-outline" size={18} color={theme.colors.primary} />
        </Pressable>
      )}

      {/* Primary Send Row */}
      <View style={styles.primaryRow}>
        <Pressable
          onPress={onSendSms}
          style={({ pressed }) => [
            styles.primaryBtn,
            { opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Ionicons
            name={sendingWithPhoto ? 'images' : 'chatbubble-ellipses'}
            size={17}
            color={theme.colors.white}
          />
          <Text style={styles.primaryBtnText}>
            {sendingWithPhoto ? 'Text + Photo' : 'Text Her'}
          </Text>
        </Pressable>

        <Pressable
          onPress={onSendWhatsApp}
          style={({ pressed }) => [
            styles.whatsappBtn,
            { opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Ionicons name="logo-whatsapp" size={17} color="#1E874B" />
          <Text style={styles.whatsappBtnText}>WhatsApp</Text>
        </Pressable>
      </View>

      {/* Compact Utility Row */}
      <View style={styles.utilityRow}>
        <Pressable
          onPress={onCopy}
          style={({ pressed }) => [
            styles.utilBtn,
            { opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <Ionicons name="copy-outline" size={15} color={theme.colors.inkSecondary} />
          <Text style={styles.utilText}>Copy</Text>
        </Pressable>

        <Pressable
          onPress={onShare}
          style={({ pressed }) => [
            styles.utilBtn,
            { opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <Ionicons name="share-outline" size={15} color={theme.colors.inkSecondary} />
          <Text style={styles.utilText}>Share</Text>
        </Pressable>

        <Pressable
          onPress={onRegenerate}
          disabled={isGenerating}
          style={({ pressed }) => [
            styles.utilBtn,
            styles.utilBtnAccent,
            { opacity: pressed || isGenerating ? 0.6 : 1 },
          ]}
        >
          <Ionicons name="refresh" size={15} color={theme.colors.primary} />
          <Text style={[styles.utilText, { color: theme.colors.primary }]}>
            {isGenerating ? 'Writing...' : 'New Take'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function createStyles(theme: FluidTheme) {
  const { colors, radius, fonts } = theme;
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: 18,
      borderWidth: theme.cardBorderWidth,
      borderColor: colors.border,
      gap: 14,
      ...theme.shadow,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    scoreBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: radius.pill,
    },
    scoreText: {
      fontFamily: fonts.body,
      fontSize: 12,
      fontWeight: '700',
    },
    editChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySoft,
    },
    editChipText: {
      fontFamily: fonts.body,
      fontSize: 12,
      fontWeight: '700',
      color: colors.onPrimarySoft,
    },
    quoteBox: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.md,
      padding: 16,
    },
    messageText: {
      fontFamily: fonts.message,
      fontSize: 19,
      lineHeight: 28,
      color: colors.ink,
    },
    messageInput: {
      fontFamily: fonts.message,
      fontSize: 18,
      lineHeight: 27,
      color: colors.ink,
      minHeight: 88,
      textAlignVertical: 'top',
    },
    photoCard: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.md,
      padding: 12,
      gap: 10,
    },
    photoTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    photoThumb: {
      width: 52,
      height: 52,
      borderRadius: radius.sm,
      backgroundColor: colors.bg,
    },
    photoThumbFallback: {
      width: 52,
      height: 52,
      borderRadius: radius.sm,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    photoLabel: {
      fontFamily: fonts.body,
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.6,
      color: colors.primary,
    },
    photoSummary: {
      fontFamily: fonts.body,
      fontSize: 13,
      lineHeight: 18,
      color: colors.ink,
      marginTop: 2,
    },
    swapBtn: {
      width: 40,
      height: 40,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    photoToggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.hairline,
    },
    photoToggleTitle: {
      fontFamily: fonts.body,
      fontSize: 14,
      fontWeight: '600',
      color: colors.ink,
    },
    attachRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      minHeight: 46,
      paddingHorizontal: 14,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceMuted,
    },
    attachRowText: {
      flex: 1,
      fontFamily: fonts.body,
      fontSize: 14,
      fontWeight: '600',
      color: colors.ink,
    },
    primaryRow: {
      flexDirection: 'row',
      gap: 10,
    },
    primaryBtn: {
      flex: 1.25,
      minHeight: 48,
      backgroundColor: colors.primary,
      borderRadius: radius.button,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingHorizontal: 14,
    },
    primaryBtnText: {
      fontFamily: fonts.body,
      fontSize: 15,
      fontWeight: '700',
      color: colors.white,
    },
    whatsappBtn: {
      flex: 1,
      minHeight: 48,
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.button,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 12,
    },
    whatsappBtnText: {
      fontFamily: fonts.body,
      fontSize: 14,
      fontWeight: '700',
      color: colors.ink,
    },
    utilityRow: {
      flexDirection: 'row',
      gap: 8,
    },
    utilBtn: {
      flex: 1,
      minHeight: 42,
      borderRadius: radius.button,
      backgroundColor: colors.surfaceMuted,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
    },
    utilBtnAccent: {
      backgroundColor: colors.primarySoft,
    },
    utilText: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '700',
      color: colors.inkSecondary,
    },
  });
}
