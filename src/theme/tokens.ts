import { Platform } from 'react-native';

export const COLORS = {
  bg: '#FAF6F1',
  bgOuter: '#EFE8DF',
  surface: '#FFFFFF',
  surfaceMuted: '#F3ECE3',
  border: '#E8DDD1',
  borderStrong: '#D8C8B8',
  ink: '#231B1A',
  inkSecondary: '#6A5A56',
  inkTertiary: '#988680',
  primary: '#B84A5E',
  primaryPressed: '#9E3A4D',
  primarySoft: '#F8E7EA',
  emerald: '#2A755C',
  emeraldSoft: '#E5F3EE',
  amber: '#B56B22',
  amberSoft: '#FBF0E4',
  danger: '#C0443E',
  dangerSoft: '#FBEAE9',
  white: '#FFFFFF',
};

export const FONTS = {
  serif: Platform.select({
    ios: 'Georgia',
    android: 'serif',
    default: 'Georgia, "Times New Roman", serif',
  }),
  sans: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    default: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  }),
};

export const RADIUS = {
  sm: 10,
  md: 16,
  lg: 22,
  pill: 999,
};

export const SHADOW = Platform.select({
  ios: {
    shadowColor: '#3A2320',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
  },
  android: {
    elevation: 3,
  },
  default: {
    boxShadow: '0 8px 24px rgba(58, 35, 32, 0.06)',
  },
});
