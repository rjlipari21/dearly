import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { DeviceAIStatus } from '../../modules/device-ai';
import { COLORS, RADIUS } from '../theme/tokens';

interface EngineStatusPillProps {
  status: DeviceAIStatus;
  onPress?: () => void;
}

export function EngineStatusPill({ status, onPress }: EngineStatusPillProps) {
  const isNativeReady = status.available;
  const isDownloadable = status.status === 'downloadable' || status.status === 'downloading';

  const label =
    status.engine === 'apple-intelligence'
      ? isNativeReady
        ? 'Apple AI'
        : 'Apple AI Off'
      : status.engine === 'gemini-nano'
        ? isNativeReady
          ? 'Gemini Nano'
          : isDownloadable
            ? 'Nano Ready'
            : 'Local Engine'
        : status.engine === 'chrome-builtin-ai'
          ? 'Chrome AI'
          : 'On-Device Local';

  const dotColor = isNativeReady
    ? COLORS.emerald
    : isDownloadable
      ? COLORS.amber
      : COLORS.primary;

  const bgColor = isNativeReady
    ? COLORS.emeraldSoft
    : isDownloadable
      ? COLORS.amberSoft
      : COLORS.surfaceMuted;

  const textColor = isNativeReady
    ? COLORS.emerald
    : isDownloadable
      ? COLORS.amber
      : COLORS.inkSecondary;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: bgColor, opacity: pressed ? 0.78 : 1 },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`AI Engine status: ${label}`}
    >
      <View style={[styles.dot, { backgroundColor: dotColor }]} />
      <Text style={[styles.label, { color: textColor }]}>{label}</Text>
      <Ionicons name="hardware-chip-outline" size={13} color={textColor} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
});
