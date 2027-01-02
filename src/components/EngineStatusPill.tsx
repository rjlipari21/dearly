import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { DeviceAIStatus } from '../../modules/device-ai';
import { useFluidTheme } from '../theme/ThemeContext';

interface EngineStatusPillProps {
  status: DeviceAIStatus;
  onPress?: () => void;
}

export function EngineStatusPill({ status, onPress }: EngineStatusPillProps) {
  const { theme } = useFluidTheme();
  const { colors, radius } = theme;
  const isNativeReady = status.available;
  const isDownloadable =
    status.status === 'downloadable' || status.status === 'downloading';

  const label =
    status.engine === 'apple-intelligence'
      ? isNativeReady
        ? 'Apple AI'
        : 'Local AI'
      : status.engine === 'gemini-nano'
        ? isNativeReady
          ? 'Gemini Nano'
          : isDownloadable
            ? 'Nano Ready'
            : 'Local AI'
        : status.engine === 'chrome-builtin-ai'
          ? 'Chrome AI'
          : 'Local AI';

  const dotColor = isNativeReady
    ? colors.emerald
    : isDownloadable
      ? colors.amber
      : colors.primary;

  const bgColor = isNativeReady
    ? colors.emeraldSoft
    : isDownloadable
      ? colors.amberSoft
      : colors.surfaceMuted;

  const textColor = isNativeReady
    ? colors.emerald
    : isDownloadable
      ? colors.amber
      : colors.inkSecondary;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        {
          backgroundColor: bgColor,
          borderRadius: radius.pill,
          borderWidth: theme.isIPhone ? 1 : 0,
          borderColor: colors.border,
          opacity: pressed ? 0.78 : 1,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`AI Engine status: ${label}`}
    >
      <View style={[styles.dot, { backgroundColor: dotColor }]} />
      <Text style={[styles.label, { color: textColor, fontFamily: theme.fonts.body }]}>
        {label}
      </Text>
      <Ionicons name="hardware-chip-outline" size={13} color={textColor} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    minHeight: 34,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
});
