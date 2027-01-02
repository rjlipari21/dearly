import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { ReminderSettings } from '../types';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

const REMINDER_TITLES = [
  'Send a little warmth her way',
  'A 10-second note can make her day',
  'Time for a fresh text for her',
  'Make her smile at her phone today',
];

export interface ReminderSyncResult {
  scheduledCount: number;
  permissionGranted: boolean;
  message: string;
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  const existing = await Notifications.getPermissionsAsync();
  if (existing.status === 'granted') return true;

  const requested = await Notifications.requestPermissionsAsync();
  return requested.status === 'granted';
}

export async function syncDailyReminders(
  settings: ReminderSettings,
  wifeName: string
): Promise<ReminderSyncResult> {
  if (Platform.OS === 'web') {
    return {
      scheduledCount: settings.enabled ? settings.daysOfWeek.length : 0,
      permissionGranted: true,
      message: settings.enabled
        ? 'Reminder schedule saved. Native push reminders activate automatically on iOS & Android.'
        : 'Daily reminders paused.',
    };
  }

  await Notifications.cancelAllScheduledNotificationsAsync();

  if (!settings.enabled || settings.daysOfWeek.length === 0) {
    return {
      scheduledCount: 0,
      permissionGranted: true,
      message: 'Daily reminders paused.',
    };
  }

  const granted = await requestNotificationPermission();
  if (!granted) {
    return {
      scheduledCount: 0,
      permissionGranted: false,
      message: 'Notification permission is off. Enable notifications in your phone settings.',
    };
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('dearly-reminders', {
      name: 'Daily Wife Text Reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 180, 100, 180],
      lightColor: '#B84A5E',
    });
  }

  const displayName = wifeName.trim() || 'your wife';
  let scheduledCount = 0;

  for (let i = 0; i < settings.daysOfWeek.length; i += 1) {
    const dayZeroBased = settings.daysOfWeek[i]; // 0 = Sun ... 6 = Sat
    // Expo weekly trigger uses 1 = Sunday ... 7 = Saturday
    const expoWeekday = dayZeroBased + 1;
    const title = REMINDER_TITLES[i % REMINDER_TITLES.length];

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body: `Tap to craft a brand-new on-device note for ${displayName}.`,
        data: { occasion: settings.preferredOccasion, rotate: settings.rotateOccasions },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday: expoWeekday,
        hour: settings.hour,
        minute: settings.minute,
        channelId: Platform.OS === 'android' ? 'dearly-reminders' : undefined,
      },
    });
    scheduledCount += 1;
  }

  return {
    scheduledCount,
    permissionGranted: true,
    message: `Scheduled ${scheduledCount} weekly reminder${scheduledCount === 1 ? '' : 's'}.`,
  };
}

export async function sendTestReminderNotification(wifeName: string): Promise<string> {
  if (Platform.OS === 'web') {
    return `Preview: "Time for a fresh text for ${wifeName.trim() || 'your wife'} — tap to generate on-device."`;
  }

  const granted = await requestNotificationPermission();
  if (!granted) {
    return 'Enable notifications in device settings to test reminders.';
  }

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Happy Wife, Happy Life Reminder',
      body: `Tap to craft a unique on-device text for ${wifeName.trim() || 'your wife'}.`,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 3,
    },
  });

  return 'Test reminder scheduled — it will arrive in 3 seconds.';
}
