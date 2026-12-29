import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useApp } from '../context/AppContext';
import { sendTestReminderNotification } from '../services/notifications';
import { COLORS, FONTS, RADIUS, SHADOW } from '../theme/tokens';

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const QUICK_TIMES = [
  { label: '7:45 AM', hour: 7, minute: 45 },
  { label: '9:30 AM', hour: 9, minute: 30 },
  { label: '12:30 PM', hour: 12, minute: 30 },
  { label: '4:30 PM', hour: 16, minute: 30 },
  { label: '8:00 PM', hour: 20, minute: 0 },
];

function formatTime(hour: number, minute: number): string {
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const mm = String(minute).padStart(2, '0');
  return `${h12}:${mm} ${period}`;
}

export function RemindersScreen() {
  const {
    profile,
    reminders,
    aiStatus,
    downloadProgress,
    updateReminders,
    refreshAIStatus,
    warmupAI,
    downloadNativeModel,
  } = useApp();

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  const toggleDay = async (dayIndex: number) => {
    const exists = reminders.daysOfWeek.includes(dayIndex);
    const nextDays = exists
      ? reminders.daysOfWeek.filter((d) => d !== dayIndex)
      : [...reminders.daysOfWeek, dayIndex].sort((a, b) => a - b);
    const msg = await updateReminders({ daysOfWeek: nextDays });
    setStatusMessage(msg);
  };

  const shiftTime = async (deltaMinutes: number) => {
    const total = (reminders.hour * 60 + reminders.minute + deltaMinutes + 1440) % 1440;
    const msg = await updateReminders({
      hour: Math.floor(total / 60),
      minute: total % 60,
    });
    setStatusMessage(msg);
  };

  const handleTestReminder = async () => {
    const msg = await sendTestReminderNotification(profile.wifeName);
    setStatusMessage(msg);
  };

  const handleRefreshAI = async () => {
    setAiBusy(true);
    try {
      const next = await refreshAIStatus();
      setStatusMessage(`AI Engine checked: ${next.engineName} (${next.status}).`);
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
          ? 'On-device AI model warmed up in memory.'
          : 'Warmup is available once native Apple Intelligence or Gemini Nano is active.'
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
        <Text style={styles.title}>Reminders & Device AI</Text>
        <Text style={styles.subtitle}>
          Stay consistent with gentle nudges and monitor your phone’s built-in
          on-device AI engine.
        </Text>
      </View>

      {statusMessage && (
        <View style={styles.banner}>
          <Ionicons name="information-circle" size={16} color={COLORS.primary} />
          <Text style={styles.bannerText}>{statusMessage}</Text>
        </View>
      )}

      {/* Daily Reminder Schedule Card */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Daily Nudge Reminder</Text>
            <Text style={styles.cardSubtitle}>
              Gentle prompt to text {profile.wifeName.trim() || 'your wife'}
            </Text>
          </View>
          <Switch
            value={reminders.enabled}
            onValueChange={async (enabled) => {
              const msg = await updateReminders({ enabled });
              setStatusMessage(msg);
            }}
            trackColor={{ false: COLORS.borderStrong, true: COLORS.primary }}
            thumbColor={COLORS.white}
          />
        </View>

        {/* Time Display + Stepper */}
        <View style={styles.timeBox}>
          <Pressable onPress={() => shiftTime(-15)} style={styles.stepBtn}>
            <Ionicons name="remove" size={18} color={COLORS.ink} />
            <Text style={styles.stepLabel}>15m</Text>
          </Pressable>

          <Text style={styles.timeValue}>
            {formatTime(reminders.hour, reminders.minute)}
          </Text>

          <Pressable onPress={() => shiftTime(15)} style={styles.stepBtn}>
            <Ionicons name="add" size={18} color={COLORS.ink} />
            <Text style={styles.stepLabel}>15m</Text>
          </Pressable>
        </View>

        {/* Quick Time Presets */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.presetRow}
        >
          {QUICK_TIMES.map((preset) => {
            const active =
              reminders.hour === preset.hour && reminders.minute === preset.minute;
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
                  style={[styles.presetText, active && styles.presetTextActive]}
                >
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Days of Week */}
        <View style={styles.daysGroup}>
          <Text style={styles.sectionLabel}>ACTIVE DAYS</Text>
          <View style={styles.daysRow}>
            {DAY_LABELS.map((label, idx) => {
              const active = reminders.daysOfWeek.includes(idx);
              return (
                <Pressable
                  key={`${label}-${idx}`}
                  onPress={() => toggleDay(idx)}
                  style={[styles.dayCircle, active && styles.dayCircleActive]}
                >
                  <Text
                    style={[styles.dayText, active && styles.dayTextActive]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Rotate Occasions */}
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.subOptionTitle}>Rotate Occasions Automatically</Text>
            <Text style={styles.cardSubtitle}>
              Mix morning, midday, romantic, and funny prompts across the week
            </Text>
          </View>
          <Switch
            value={reminders.rotateOccasions}
            onValueChange={async (rotateOccasions) => {
              const msg = await updateReminders({ rotateOccasions });
              setStatusMessage(msg);
            }}
            trackColor={{ false: COLORS.borderStrong, true: COLORS.primary }}
            thumbColor={COLORS.white}
          />
        </View>

        <Pressable onPress={handleTestReminder} style={styles.outlineBtn}>
          <Ionicons name="notifications-outline" size={16} color={COLORS.ink} />
          <Text style={styles.outlineBtnText}>Send Test Reminder</Text>
        </Pressable>
      </View>

      {/* On-Device AI Engine Diagnostics Card */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>On-Device AI Engine</Text>
            <Text style={styles.cardSubtitle}>
              Platform: {Platform.OS.toUpperCase()} · Zero cloud API keys needed
            </Text>
          </View>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: aiStatus.available
                  ? COLORS.emeraldSoft
                  : COLORS.amberSoft,
              },
            ]}
          >
            <Text
              style={[
                styles.statusPillText,
                { color: aiStatus.available ? COLORS.emerald : COLORS.amber },
              ]}
            >
              {aiStatus.available ? 'READY' : aiStatus.status.toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={styles.diagBox}>
          <Text style={styles.diagEngine}>{aiStatus.engineName}</Text>
          <Text style={styles.diagReason}>{aiStatus.reason}</Text>
        </View>

        {downloadProgress && downloadProgress.state === 'progress' && (
          <Text style={styles.progressText}>
            Downloading Gemini Nano:{' '}
            {(downloadProgress.bytesDownloaded / (1024 * 1024)).toFixed(1)} MB
          </Text>
        )}

        <View style={styles.aiButtonRow}>
          <Pressable
            onPress={handleRefreshAI}
            disabled={aiBusy}
            style={[styles.outlineBtn, { flex: 1 }]}
          >
            {aiBusy ? (
              <ActivityIndicator size="small" color={COLORS.ink} />
            ) : (
              <Ionicons name="refresh-outline" size={16} color={COLORS.ink} />
            )}
            <Text style={styles.outlineBtnText}>Refresh</Text>
          </Pressable>

          {aiStatus.supportsDownload ? (
            <Pressable
              onPress={handleDownloadModel}
              disabled={aiBusy}
              style={[styles.primarySmallBtn, { flex: 1 }]}
            >
              <Ionicons name="download-outline" size={16} color={COLORS.white} />
              <Text style={styles.primarySmallText}>Download Nano</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={handleWarmup}
              disabled={aiBusy}
              style={[styles.outlineBtn, { flex: 1 }]}
            >
              <Ionicons name="flash-outline" size={16} color={COLORS.primary} />
              <Text style={styles.outlineBtnText}>Warm Up</Text>
            </Pressable>
          )}
        </View>

        {/* Native Hardware Requirements Info */}
        <View style={styles.specList}>
          <View style={styles.specRow}>
            <Ionicons name="logo-apple" size={15} color={COLORS.inkSecondary} />
            <Text style={styles.specText}>
              <Text style={styles.specBold}>iOS:</Text> Bridges Apple{' '}
              FoundationModels (`LanguageModelSession`) on iOS 26+ with Apple
              Intelligence enabled.
            </Text>
          </View>
          <View style={styles.specRow}>
            <Ionicons name="logo-android" size={15} color={COLORS.inkSecondary} />
            <Text style={styles.specText}>
              <Text style={styles.specBold}>Android:</Text> Bridges Gemini Nano
              via ML Kit GenAI Prompt API (`com.google.mlkit:genai-prompt`) &
              AICore.
            </Text>
          </View>
          <View style={styles.specRow}>
            <Ionicons name="sparkles-outline" size={15} color={COLORS.inkSecondary} />
            <Text style={styles.specText}>
              <Text style={styles.specBold}>Fallback:</Text> Automatically uses
              the offline Local Craft Engine in web previews, simulators, or
              older devices.
            </Text>
          </View>
        </View>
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
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
  },
  bannerText: {
    fontSize: 13,
    color: COLORS.primary,
    fontWeight: '600',
    flex: 1,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 15,
    ...SHADOW,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.ink,
  },
  cardSubtitle: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.inkSecondary,
    marginTop: 2,
  },
  subOptionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
  },
  timeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FCF9F5',
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  stepBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  stepLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.ink,
  },
  timeValue: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.ink,
    fontVariant: ['tabular-nums'],
  },
  presetRow: {
    gap: 7,
  },
  presetPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
  },
  presetPillActive: {
    backgroundColor: COLORS.primarySoft,
  },
  presetText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  presetTextActive: {
    color: COLORS.primary,
  },
  daysGroup: {
    gap: 9,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.inkTertiary,
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dayCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dayCircleActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  dayText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.inkSecondary,
  },
  dayTextActive: {
    color: COLORS.white,
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
  },
  outlineBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  primarySmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
  },
  primarySmallText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.white,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  diagBox: {
    backgroundColor: '#FCF9F5',
    borderRadius: RADIUS.md,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  diagEngine: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  diagReason: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.inkSecondary,
  },
  progressText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  aiButtonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  specList: {
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F2EAE1',
  },
  specRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  specText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.inkSecondary,
  },
  specBold: {
    fontWeight: '700',
    color: COLORS.ink,
  },
});
