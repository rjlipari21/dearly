import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Linking, Platform, Share } from 'react-native';

function sanitizePhone(phoneNumber?: string): string {
  if (!phoneNumber) return '';
  return phoneNumber.replace(/[^\d+]/g, '');
}

export async function triggerLightHaptic(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Ignore on unsupported devices
  }
}

export async function triggerSuccessHaptic(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // Ignore on unsupported devices
  }
}

export async function copyTextMessage(text: string): Promise<boolean> {
  try {
    await Clipboard.setStringAsync(text);
    await triggerSuccessHaptic();
    return true;
  } catch {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return false;
  }
}

export async function openSmsComposer(
  text: string,
  phoneNumber?: string
): Promise<{ opened: boolean; fallbackCopied: boolean }> {
  const cleanedPhone = sanitizePhone(phoneNumber);
  const encoded = encodeURIComponent(text);
  const separator = Platform.OS === 'ios' ? '&' : '?';
  const smsUrl = cleanedPhone
    ? `sms:${cleanedPhone}${separator}body=${encoded}`
    : `sms:${separator}body=${encoded}`;

  try {
    const supported = await Linking.canOpenURL(smsUrl);
    if (supported) {
      await Linking.openURL(smsUrl);
      await triggerSuccessHaptic();
      return { opened: true, fallbackCopied: false };
    }
  } catch {
    // Fall through to clipboard copy fallback
  }

  const copied = await copyTextMessage(text);
  return { opened: false, fallbackCopied: copied };
}

export async function openWhatsAppComposer(
  text: string,
  phoneNumber?: string
): Promise<{ opened: boolean; fallbackCopied: boolean }> {
  const digits = sanitizePhone(phoneNumber).replace(/^\+/, '');
  const encoded = encodeURIComponent(text);
  const url = digits
    ? `https://wa.me/${digits}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;

  try {
    const supported = await Linking.canOpenURL(url);
    if (supported) {
      await Linking.openURL(url);
      await triggerSuccessHaptic();
      return { opened: true, fallbackCopied: false };
    }
  } catch {
    // Fall through to clipboard copy fallback
  }

  const copied = await copyTextMessage(text);
  return { opened: false, fallbackCopied: copied };
}

export async function shareTextMessage(text: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ text });
        return true;
      } catch {
        return copyTextMessage(text);
      }
    }
    return copyTextMessage(text);
  }

  try {
    await Share.share({ message: text });
    return true;
  } catch {
    return false;
  }
}
