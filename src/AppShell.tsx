import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from './context/AppContext';
import { ComposeScreen } from './screens/ComposeScreen';
import { PhotosScreen } from './screens/PhotosScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { triggerLightHaptic } from './services/messaging';
import { useFluidTheme } from './theme/ThemeContext';
import type { FluidTheme } from './theme/fluidTheme';
import type { CloudPhotoProvider } from './types';

type TabKey = 'generate' | 'photos' | 'profile' | 'settings';

const TABS: Array<{
  key: TabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}> = [
  {
    key: 'generate',
    label: 'Generate',
    icon: 'sparkles-outline',
    activeIcon: 'sparkles',
  },
  {
    key: 'photos',
    label: 'Photos',
    icon: 'images-outline',
    activeIcon: 'images',
  },
  {
    key: 'profile',
    label: 'Her',
    icon: 'heart-outline',
    activeIcon: 'heart',
  },
  {
    key: 'settings',
    label: 'Settings',
    icon: 'settings-outline',
    activeIcon: 'settings',
  },
];

export function AppShell() {
  const [activeTab, setActiveTab] = useState<TabKey>('generate');
  const [initialCloudProvider, setInitialCloudProvider] =
    useState<CloudPhotoProvider | null>(null);
  const [prefilledContext, setPrefilledContext] = useState<string | null>(null);

  const { photoMemories, selectPhotoMemoryForCompose } = useApp();
  const { theme } = useFluidTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const handleSelectTab = (key: TabKey) => {
    triggerLightHaptic();
    setInitialCloudProvider(null);
    setActiveTab(key);
  };

  return (
    <View style={styles.outerWrapper}>
      <SafeAreaView style={styles.phoneFrame} edges={['top', 'bottom']}>
        <StatusBar style="dark" />

        <View style={styles.screenArea}>
          {activeTab === 'generate' && (
            <ComposeScreen
              onOpenSettings={() => handleSelectTab('settings')}
              onOpenProfile={() => handleSelectTab('profile')}
              onOpenPhotos={(provider) => {
                setInitialCloudProvider(provider ?? null);
                setActiveTab('photos');
              }}
              prefilledContext={prefilledContext}
              onClearPrefilledContext={() => setPrefilledContext(null)}
            />
          )}
          {activeTab === 'photos' && (
            <PhotosScreen
              initialProvider={initialCloudProvider}
              onCraftFromPhoto={(memory) => {
                selectPhotoMemoryForCompose(memory.id);
                setActiveTab('generate');
              }}
            />
          )}
          {activeTab === 'profile' && (
            <ProfileScreen
              onWriteForDate={(ctx) => {
                setPrefilledContext(ctx);
                setActiveTab('generate');
              }}
            />
          )}
          {activeTab === 'settings' && <SettingsScreen />}
        </View>

        {/* OS-Adaptive Navigation Bar: Material 3 Bar on Pixel vs Floating Liquid Glass Capsule on iPhone */}
        <View style={styles.tabBarOuter}>
          <View style={styles.tabBar}>
            {TABS.map((tab) => {
              const active = tab.key === activeTab;
              const badgeCount =
                tab.key === 'photos' ? photoMemories.length : 0;

              return (
                <Pressable
                  key={tab.key}
                  onPress={() => handleSelectTab(tab.key)}
                  style={[
                    styles.tabItem,
                    theme.isIPhone && active && styles.iosActiveTabItem,
                  ]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <View
                    style={[
                      styles.iconIndicator,
                      theme.isPixel && active && styles.pixelActivePill,
                    ]}
                  >
                    <Ionicons
                      name={active ? tab.activeIcon : tab.icon}
                      size={21}
                      color={
                        active
                          ? theme.isPixel
                            ? theme.colors.onPrimarySoft
                            : theme.colors.primary
                          : theme.colors.inkTertiary
                      }
                    />
                    {badgeCount > 0 && (
                      <View style={styles.countDot}>
                        <Text style={styles.countDotText}>
                          {badgeCount > 99 ? '99+' : badgeCount}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text
                    style={[styles.tabLabel, active && styles.tabLabelActive]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

function createStyles(theme: FluidTheme) {
  const { colors, radius, fonts } = theme;
  return StyleSheet.create({
    outerWrapper: {
      flex: 1,
      backgroundColor: Platform.OS === 'web' ? colors.bgOuter : colors.bg,
      alignItems: 'center',
    },
    phoneFrame: {
      flex: 1,
      width: '100%',
      maxWidth: Platform.OS === 'web' ? 430 : undefined,
      backgroundColor: colors.bg,
      ...(Platform.OS === 'web'
        ? {
            borderLeftWidth: 1,
            borderRightWidth: 1,
            borderColor: colors.border,
            ...theme.shadow,
          }
        : {}),
    },
    screenArea: {
      flex: 1,
    },
    tabBarOuter: {
      backgroundColor: theme.isIPhone ? 'transparent' : colors.tabBarBg,
      paddingHorizontal: theme.isIPhone ? 14 : 6,
      paddingTop: theme.isIPhone ? 6 : 8,
      paddingBottom: theme.isIPhone ? 10 : Platform.OS === 'ios' ? 6 : 10,
      borderTopWidth: theme.isPixel ? StyleSheet.hairlineWidth : 0,
      borderTopColor: colors.tabBarBorder,
    },
    tabBar: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.isIPhone ? colors.tabBarBg : 'transparent',
      borderRadius: theme.isIPhone ? radius.pill : 0,
      paddingVertical: theme.isIPhone ? 6 : 0,
      paddingHorizontal: theme.isIPhone ? 6 : 0,
      borderWidth: theme.isIPhone ? 1 : 0,
      borderColor: colors.tabBarBorder,
      ...(theme.isIPhone ? theme.floatingShadow : {}),
    },
    tabItem: {
      flex: 1,
      minHeight: 50,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
      borderRadius: radius.pill,
    },
    iosActiveTabItem: {
      backgroundColor: colors.tabPillBg,
    },
    iconIndicator: {
      minWidth: 58,
      height: 30,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    pixelActivePill: {
      backgroundColor: colors.tabPillBg,
    },
    tabLabel: {
      fontFamily: fonts.body,
      fontSize: 11,
      fontWeight: '600',
      color: colors.inkTertiary,
    },
    tabLabelActive: {
      color: theme.isPixel ? colors.ink : colors.primary,
      fontWeight: '700',
    },
    countDot: {
      position: 'absolute',
      top: -2,
      right: 10,
      minWidth: 16,
      height: 16,
      borderRadius: 8,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 4,
    },
    countDotText: {
      color: colors.white,
      fontSize: 9,
      fontWeight: '800',
    },
  });
}
