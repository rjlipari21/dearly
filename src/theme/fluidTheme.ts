import { Platform } from 'react-native';

export type DesignMode = 'auto' | 'pixel' | 'iphone';
export type ResolvedDesign = 'pixel' | 'iphone';

export interface FluidTheme {
  design: ResolvedDesign;
  isPixel: boolean;
  isIPhone: boolean;
  colors: {
    bg: string;
    bgOuter: string;
    surface: string;
    surfaceMuted: string;
    surfaceElevated: string;
    border: string;
    borderStrong: string;
    hairline: string;
    ink: string;
    inkSecondary: string;
    inkTertiary: string;
    primary: string;
    primaryPressed: string;
    primarySoft: string;
    onPrimarySoft: string;
    accentBlue: string;
    emerald: string;
    emeraldSoft: string;
    amber: string;
    amberSoft: string;
    danger: string;
    dangerSoft: string;
    white: string;
    tabBarBg: string;
    tabBarBorder: string;
    tabPillBg: string;
    segmentTrack: string;
    segmentActiveBg: string;
  };
  radius: {
    sm: number;
    md: number;
    lg: number;
    card: number;
    button: number;
    input: number;
    pill: number;
  };
  fonts: {
    display: string | undefined;
    body: string | undefined;
    message: string | undefined;
  };
  cardBorderWidth: number;
  shadow: Record<string, unknown>;
  floatingShadow: Record<string, unknown>;
}

export function detectDeviceDesign(): ResolvedDesign {
  if (Platform.OS === 'ios') return 'iphone';
  if (Platform.OS === 'android') return 'pixel';
  if (typeof navigator !== 'undefined' && navigator.userAgent) {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod|Macintosh/i.test(ua) && !/Android/i.test(ua)) {
      return 'iphone';
    }
  }
  return 'pixel';
}

export function resolveDesign(mode: DesignMode): ResolvedDesign {
  if (mode === 'pixel' || mode === 'iphone') return mode;
  return detectDeviceDesign();
}

export const PIXEL_FLUID_THEME: FluidTheme = {
  design: 'pixel',
  isPixel: true,
  isIPhone: false,
  colors: {
    bg: '#F8F4F6',
    bgOuter: '#ECE5E9',
    surface: '#FFFFFF',
    surfaceMuted: '#F1E9ED',
    surfaceElevated: '#FDFBFC',
    border: 'rgba(43, 27, 35, 0.08)',
    borderStrong: 'rgba(43, 27, 35, 0.16)',
    hairline: 'rgba(43, 27, 35, 0.07)',
    ink: '#1F1A1C',
    inkSecondary: '#584B51',
    inkTertiary: '#85777D',
    primary: '#B02A57',
    primaryPressed: '#922047',
    primarySoft: '#FCDCE6',
    onPrimarySoft: '#49071F',
    accentBlue: '#1A73E8',
    emerald: '#1B7351',
    emeraldSoft: '#D9F2E6',
    amber: '#A85C0B',
    amberSoft: '#FDECD6',
    danger: '#B3261E',
    dangerSoft: '#F9DEDC',
    white: '#FFFFFF',
    tabBarBg: '#F4EDF0',
    tabBarBorder: 'rgba(43, 27, 35, 0.06)',
    tabPillBg: '#FCDCE6',
    segmentTrack: '#EDE4E8',
    segmentActiveBg: '#B02A57',
  },
  radius: {
    sm: 14,
    md: 20,
    lg: 26,
    card: 26,
    button: 999,
    input: 18,
    pill: 999,
  },
  fonts: {
    display: Platform.select({
      android: 'sans-serif-medium',
      ios: 'System',
      default: 'Roboto, "Google Sans", system-ui, -apple-system, sans-serif',
    }),
    body: Platform.select({
      android: 'sans-serif',
      ios: 'System',
      default: 'Roboto, system-ui, -apple-system, sans-serif',
    }),
    message: Platform.select({
      android: 'sans-serif',
      ios: 'System',
      default: 'Roboto, system-ui, -apple-system, sans-serif',
    }),
  },
  cardBorderWidth: 0,
  shadow:
    Platform.select<Record<string, unknown>>({
      android: { elevation: 1 },
      ios: {
        shadowColor: '#2B1B23',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      default: {
        boxShadow: '0 2px 10px rgba(43, 27, 35, 0.05)',
      },
    }) ?? {},
  floatingShadow:
    Platform.select<Record<string, unknown>>({
      android: { elevation: 3 },
      ios: {
        shadowColor: '#2B1B23',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
      },
      default: {
        boxShadow: '0 6px 20px rgba(43, 27, 35, 0.08)',
      },
    }) ?? {},
};

export const IPHONE_FLUID_THEME: FluidTheme = {
  design: 'iphone',
  isPixel: false,
  isIPhone: true,
  colors: {
    bg: '#F2F2F7',
    bgOuter: '#E5E5EA',
    surface: '#FFFFFF',
    surfaceMuted: '#EFEFF4',
    surfaceElevated: 'rgba(255, 255, 255, 0.92)',
    border: 'rgba(60, 60, 67, 0.12)',
    borderStrong: 'rgba(60, 60, 67, 0.22)',
    hairline: 'rgba(60, 60, 67, 0.14)',
    ink: '#1C1C1E',
    inkSecondary: '#636366',
    inkTertiary: '#8E8E93',
    primary: '#D6335C',
    primaryPressed: '#B8254A',
    primarySoft: 'rgba(214, 51, 92, 0.12)',
    onPrimarySoft: '#A31F41',
    accentBlue: '#007AFF',
    emerald: '#1E824C',
    emeraldSoft: 'rgba(52, 199, 89, 0.14)',
    amber: '#C76A00',
    amberSoft: 'rgba(255, 149, 0, 0.14)',
    danger: '#FF3B30',
    dangerSoft: 'rgba(255, 59, 48, 0.12)',
    white: '#FFFFFF',
    tabBarBg: 'rgba(255, 255, 255, 0.88)',
    tabBarBorder: 'rgba(60, 60, 67, 0.12)',
    tabPillBg: 'rgba(214, 51, 92, 0.13)',
    segmentTrack: '#E5E5EA',
    segmentActiveBg: '#FFFFFF',
  },
  radius: {
    sm: 10,
    md: 14,
    lg: 20,
    card: 20,
    button: 14,
    input: 12,
    pill: 999,
  },
  fonts: {
    display: Platform.select({
      ios: 'System',
      android: 'sans-serif-medium',
      default: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif',
    }),
    body: Platform.select({
      ios: 'System',
      android: 'sans-serif',
      default: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif',
    }),
    message: Platform.select({
      ios: 'Georgia',
      android: 'serif',
      default: 'Georgia, "New York", serif',
    }),
  },
  cardBorderWidth: 1,
  shadow:
    Platform.select<Record<string, unknown>>({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.05,
        shadowRadius: 12,
      },
      android: { elevation: 2 },
      default: {
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.05)',
      },
    }) ?? {},
  floatingShadow:
    Platform.select<Record<string, unknown>>({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.12,
        shadowRadius: 24,
      },
      android: { elevation: 6 },
      default: {
        boxShadow: '0 10px 30px rgba(0, 0, 0, 0.12)',
      },
    }) ?? {},
};

export function getFluidTheme(mode: DesignMode): FluidTheme {
  return resolveDesign(mode) === 'iphone' ? IPHONE_FLUID_THEME : PIXEL_FLUID_THEME;
}
