import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useApp } from '../context/AppContext';
import { triggerLightHaptic } from '../services/messaging';
import { sendTestReminderNotification } from '../services/notifications';
import { useFluidTheme } from '../theme/ThemeContext';
import type { DesignMode, FluidTheme } from '../theme/fluidTheme';

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const QUICK_TIMES = [
  { label: '8:00 AM', hour: 8, minute: 0 },
  { label: '9:30 AM', hour: 9, minute: 30 },
  { label: '12:30 PM', hour: 12, minute: 30 },
  { label: '5:00 PM', hour: 17, minute: 0 },
  { label: '8:00 PM', hour: 20, minute: 0 },
];

const DESIGN_OPTIONS: Array<{ id: DesignMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'pixel', label: 'Pixel' },
  { id: 'iphone', label: 'iPhone' },
];

function formatTime(hour: number, minute: number): string {
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const mm = String(minute).padStart(2, '0');
  return `${h12}:${mm} ${period}`;
}

export function SettingsScreen() {
  const {
    profile,
    reminders,
    aiStatus,
    downloadProgress,
    history,
    photoMemories,
    designMode,
    updateProfile,
    updateDesignMode,
    updateReminders,
    refreshAIStatus,
    warmupAI,
    downloadNativeModel,
    clearHistory,
    clearPhotoMemories,
  } = useApp();

  const { theme, detectedDesign } = useFluidTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  const detectedLabel =
    Platform.OS === 'ios'
      ? 'iOS · Fluid iPhone'
      : Platform.OS === 'android'
        ? 'Android · Fluid Pixel'
        : detectedDesign === 'iphone'
          ? 'Auto · Fluid iPhone'
          : 'Auto · Fluid Pixel';

  const toggleDay = async (dayIndex: number) => {
    triggerLightHaptic();
    const exists = reminders.daysOfWeek.includes(dayIndex);
    const nextDays = exists
      ? reminders.daysOfWeek.filter((d) => d !== dayIndex)
      : [...reminders.daysOfWeek, dayIndex].sort((a, b) => a - b);
    const msg = await updateReminders({ daysOfWeek: nextDays });
    setStatusMessage(msg);
  };

  const shiftTime = async (deltaMinutes: number) => {
    triggerLightHaptic();
    const total =
      (reminders.hour * 60 + reminders.minute + deltaMinutes + 1440) % 1440;
    const msg = await updateReminders({
      hour: Math.floor(total / 60),
      minute: total % 60,
    });
    setStatusMessage(msg);
  };

  const handleRefreshAI = async () => {
    setAiBusy(true);
    try {
      const next = await refreshAIStatus();
      setStatusMessage(`Engine checked: ${next.engineName} (${next.status}).`);
    } finally {
      setAiBusy(false);
    }
  };

  const handleWarmup = async () => {
    setAiBusy(true);
    try {
      const ok = await warmupAI();
      setStatusMessage(
        ok
          ? 'On-device AI warmed up.'
          : 'Warmup is active once Apple Intelligence or Gemini Nano is ready.'
      );
    } finally {
      setAiBusy(false);
    }
  };

  const handleDownloadModel = async () => {
    setAiBusy(true);
    try {
      const msg = await downloadNativeModel();
      setStatusMessage(msg);
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.subtitle}>
          Appearance, messaging, on-device AI &amp; reminders
        </Text>
      </View>

      {statusMessage && (
        <View style={styles.banner}>
          <Ionicons
            name="information-circle"
            size={16}
            color={theme.colors.primary}
          />
          <Text style={styles.bannerText}>{statusMessage}</Text>
        </View>
      )}

      {/* Adaptive Fluid Interface */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Adaptive Interface</Text>
            <Text style={styles.cardSub}>Detected: {detectedLabel}</Text>
          </View>
          <View style={styles.activeBadge}>
            <Text style={styles.activeBadgeText}>
              {theme.isIPhone ? 'iPhone Fluid' : 'Pixel Fluid'}
            </Text>
          </View>
        </View>

        <View style={styles.segmentTrack}>
          {DESIGN_OPTIONS.map((opt) => {
            const active = designMode === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => {
                  triggerLightHaptic();
                  updateDesignMode(opt.id);
                }}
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

      {/* Messaging Preferences */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Messaging</Text>

        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowLabel}>Tasteful Emojis</Text>
            <Text style={styles.rowSub}>Allow up to 1 natural emoji</Text>
          </View>
          <Switch
            value={profile.emojisEnabled}
            onValueChange={(emojisEnabled) => updateProfile({ emojisEnabled })}
            trackColor={{
              false: theme.colors.borderStrong,
              true: theme.colors.primary,
            }}
            thumbColor={theme.colors.white}
          />
        </View>

        <View style={styles.divider} />

        <View style={{ gap: 8 }}>
          <Text style={styles.rowLabel}>Preferred Send App</Text>
          <View style={styles.segmentTrack}>
            {(
              [
                { id: 'sms', label: 'Messages / SMS' },
                { id: 'whatsapp', label: 'WhatsApp' },
              ] as const
            ).map((opt) => {
              const active = profile.preferredChannel === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    triggerLightHaptic();
                    updateProfile({ preferredChannel: opt.id });
                  }}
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
      </View>

      {/* On-Device AI Engine */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>On-Device AI Engine</Text>
            <Text style={styles.cardSub}>{aiStatus.engineName}</Text>
          </View>
          <View
            style={[
              styles.activeBadge,
              {
                backgroundColor: aiStatus.available
                  ? theme.colors.emeraldSoft
                  : theme.colors.surfaceMuted,
              },
            ]}
          >
            <Text
              style={[
                styles.activeBadgeText,
                {
                  color: aiStatus.available
                    ? theme.colors.emerald
                    : theme.colors.inkSecondary,
                },
              ]}
            >
              {aiStatus.available ? 'Active' : 'Local Engine'}
            </Text>
          </View>
        </View>

        <Text style={styles.helperText}>{aiStatus.reason}</Text>

        {downloadProgress &&
          (downloadProgress.state === 'started' ||
            downloadProgress.state === 'progress') && (
            <Text style={styles.helperText}>
              Downloading on-device model... {downloadProgress.bytesDownloaded ?? 0} bytes
            </Text>
          )}

        <View style={styles.btnRow}>
          <Pressable
            onPress={handleRefreshAI}
            disabled={aiBusy}
            style={styles.tonalBtn}
          >
            {aiBusy ? (
              <ActivityIndicator size="small" color={theme.colors.ink} />
            ) : (
              <Ionicons name="refresh" size={15} color={theme.colors.ink} />
            )}
            <Text style={styles.tonalBtnText}>Check</Text>
          </Pressable>

          <Pressable
            onPress={handleWarmup}
            disabled={aiBusy}
            style={styles.tonalBtn}
          >
            <Ionicons name="flash-outline" size={15} color={theme.colors.ink} />
            <Text style={styles.tonalBtnText}>Warm Up</Text>
          </Pressable>

          {aiStatus.supportsDownload && (
            <Pressable
              onPress={handleDownloadModel}
              disabled={aiBusy}
              style={[styles.tonalBtn, { backgroundColor: theme.colors.primarySoft }]}
            >
              <Ionicons
                name="download-outline"
                size={15}
                color={theme.colors.onPrimarySoft}
              />
              <Text
                style={[
                  styles.tonalBtnText,
                  { color: theme.colors.onPrimarySoft },
                ]}
              >
                Download
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Daily Reminders */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Daily Reminders</Text>
            <Text style={styles.cardSub}>
              Gentle nudge to text {profile.wifeName.trim() || 'your wife'}
            </Text>
          </View>
          <Switch
            value={reminders.enabled}
            onValueChange={async (enabled) => {
              const msg = await updateReminders({ enabled });
              setStatusMessage(msg);
            }}
            trackColor={{
              false: theme.colors.borderStrong,
              true: theme.colors.primary,
            }}
            thumbColor={theme.colors.white}
          />
        </View>

        <View style={styles.timeStepper}>
          <Pressable onPress={() => shiftTime(-15)} style={styles.stepBtn}>
            <Ionicons name="remove" size={18} color={theme.colors.ink} />
          </Pressable>
          <Text style={styles.timeVal}>
            {formatTime(reminders.hour, reminders.minute)}
          </Text>
          <Pressable onPress={() => shiftTime(15)} style={styles.stepBtn}>
            <Ionicons name="add" size={18} color={theme.colors.ink} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.presetRow}
        >
          {QUICK_TIMES.map((preset) => {
            const active =
              reminders.hour === preset.hour &&
              reminders.minute === preset.minute;
            return (
              <Pressable
                key={preset.label}
                onPress={async () => {
                  const msg = await updateReminders({
                    hour: preset.hour,
                    minute: preset.minute,
                  });
                  setStatusMessage(msg);
                }}
                style={[styles.presetPill, active && styles.presetPillActive]}
              >
                <Text
                  style={[
                    styles.presetText,
                    active && styles.presetTextActive,
                  ]}
                >
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.daysRow}>
          {DAY_LABELS.map((label, idx) => {
            const active = reminders.daysOfWeek.includes(idx);
            return (
              <Pressable
                key={`${label}-${idx}`}
                onPress={() => toggleDay(idx)}
                style={[styles.dayCircle, active && styles.dayCircleActive]}
              >
                <Text style={[styles.dayText, active && styles.dayTextActive]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={async () => {
            const msg = await sendTestReminderNotification(profile.wifeName);
            setStatusMessage(msg);
          }}
          style={styles.tonalFullBtn}
        >
          <Ionicons
            name="notifications-outline"
            size={16}
            color={theme.colors.ink}
          />
          <Text style={styles.tonalBtnText}>Send Test Reminder</Text>
        </Pressable>
      </View>

      {/* Privacy & Data */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Privacy &amp; Data</Text>
        <Text style={styles.helperText}>
          Happy Wife, Happy Life stores all photos, dates, moments, and message
          history strictly on your device. Zero accounts or cloud tracking.
        </Text>

        <Pressable
          onPress={() =>
            Linking.openURL(
              'https://rjlipari21.github.io/dearly/privacy-policy.html'
            ).catch(() => {})
          }
          style={styles.settingLinkRow}
        >
          <Text style={styles.rowLabel}>Privacy Policy</Text>
          <Ionicons
            name="open-outline"
            size={16}
            color={theme.colors.inkTertiary}
          />
        </Pressable>

        <View style={styles.divider} />

        <View style={styles.btnRow}>
          <Pressable
            onPress={() => {
              clearHistory();
              setStatusMessage('Cleared saved message history.');
            }}
            disabled={history.length === 0}
            style={[
              styles.dangerBtn,
              { opacity: history.length === 0 ? 0.45 : 1 },
            ]}
          >
            <Text style={styles.dangerBtnText}>
              Clear History ({history.length})
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              clearPhotoMemories();
              setStatusMessage('Cleared scanned photo memories.');
            }}
            disabled={photoMemories.length === 0}
            style={[
              styles.dangerBtn,
              { opacity: photoMemories.length === 0 ? 0.45 : 1 },
            ]}
          >
            <Text style={styles.dangerBtnText}>
              Clear Photos ({photoMemories.length})
            </Text>
          </Pressable>
        </View>
      </View>

      <Text style={styles.versionFoot}>Happy Wife, Happy Life · v2.0.0</Text>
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
    cardSub: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.inkSecondary,
      marginTop: 1,
    },
    rowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    rowLabel: {
      fontFamily: fonts.body,
      fontSize: 15,
      fontWeight: '600',
      color: colors.ink,
    },
    rowSub: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.inkSecondary,
      marginTop: 1,
    },
    activeBadge: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySoft,
    },
    activeBadgeText: {
      fontFamily: fonts.body,
      fontSize: 12,
      fontWeight: '700',
      color: colors.onPrimarySoft,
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
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.hairline,
    },
    helperText: {
      fontFamily: fonts.body,
      fontSize: 13,
      lineHeight: 19,
      color: colors.inkSecondary,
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
      paddingHorizontal: 10,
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
    tonalBtnText: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '700',
      color: colors.ink,
    },
    timeStepper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.md,
      padding: 6,
    },
    stepBtn: {
      width: 44,
      height: 44,
      borderRadius: radius.button,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    timeVal: {
      fontFamily: fonts.display,
      fontSize: 22,
      fontWeight: '700',
      color: colors.ink,
    },
    presetRow: {
      gap: 7,
    },
    presetPill: {
      minHeight: 36,
      paddingHorizontal: 12,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceMuted,
      justifyContent: 'center',
    },
    presetPillActive: {
      backgroundColor: colors.primarySoft,
    },
    presetText: {
      fontFamily: fonts.body,
      fontSize: 12,
      fontWeight: '600',
      color: colors.inkSecondary,
    },
    presetTextActive: {
      color: colors.onPrimarySoft,
      fontWeight: '700',
    },
    daysRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 6,
    },
    dayCircle: {
      flex: 1,
      height: 40,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dayCircleActive: {
      backgroundColor: colors.primary,
    },
    dayText: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '700',
      color: colors.inkSecondary,
    },
    dayTextActive: {
      color: colors.white,
    },
    settingLinkRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 44,
    },
    dangerBtn: {
      flex: 1,
      minHeight: 42,
      borderRadius: radius.button,
      backgroundColor: colors.dangerSoft,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 8,
    },
    dangerBtnText: {
      fontFamily: fonts.body,
      fontSize: 12,
      fontWeight: '700',
      color: colors.danger,
    },
    versionFoot: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.inkTertiary,
      textAlign: 'center',
      paddingVertical: 6,
    },
  });
}
