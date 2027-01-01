import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from './context/AppContext';
import { ComposeScreen } from './screens/ComposeScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { PhotosScreen } from './screens/PhotosScreen';
import { RemindersScreen } from './screens/RemindersScreen';
import { VaultScreen } from './screens/VaultScreen';
import { COLORS, RADIUS, SHADOW } from './theme/tokens';
import type { CloudPhotoProvider } from './types';

type TabKey = 'compose' | 'photos' | 'vault' | 'history' | 'reminders';

const TABS: Array<{
  key: TabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}> = [
  {
    key: 'compose',
    label: 'Compose',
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
    key: 'vault',
    label: 'Vault',
    icon: 'heart-outline',
    activeIcon: 'heart',
  },
  {
    key: 'history',
    label: 'History',
    icon: 'time-outline',
    activeIcon: 'time',
  },
  {
    key: 'reminders',
    label: 'Alerts',
    icon: 'notifications-outline',
    activeIcon: 'notifications',
  },
];

export function AppShell() {
  const [activeTab, setActiveTab] = useState<TabKey>('compose');
  const [initialCloudProvider, setInitialCloudProvider] =
    useState<CloudPhotoProvider | null>(null);
  const { history, photoMemories, selectPhotoMemoryForCompose } = useApp();

  return (
    <View style={styles.outerWrapper}>
      <SafeAreaView style={styles.phoneFrame} edges={['top', 'bottom']}>
        <StatusBar style="dark" />

        <View style={styles.screenArea}>
          {activeTab === 'compose' && (
            <ComposeScreen
              onOpenAIStatus={() => setActiveTab('reminders')}
              onOpenVault={() => setActiveTab('vault')}
              onOpenPhotos={(provider) => {
                setInitialCloudProvider(provider ?? null);
                setActiveTab('photos');
              }}
            />
          )}
          {activeTab === 'photos' && (
            <PhotosScreen
              initialProvider={initialCloudProvider}
              onCraftFromPhoto={(memory) => {
                selectPhotoMemoryForCompose(memory.id);
                setActiveTab('compose');
              }}
            />
          )}
          {activeTab === 'vault' && <VaultScreen />}
          {activeTab === 'history' && <HistoryScreen />}
          {activeTab === 'reminders' && <RemindersScreen />}
        </View>

        <View style={styles.tabBar}>
          {TABS.map((tab) => {
            const active = tab.key === activeTab;
            const badgeCount =
              tab.key === 'history'
                ? history.length
                : tab.key === 'photos'
                  ? photoMemories.length
                  : 0;
            return (
              <Pressable
                key={tab.key}
                onPress={() => {
                  setInitialCloudProvider(null);
                  setActiveTab(tab.key);
                }}
                style={styles.tabItem}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <View style={[styles.tabPill, active && styles.tabPillActive]}>
                  <Ionicons
                    name={active ? tab.activeIcon : tab.icon}
                    size={19}
                    color={active ? COLORS.primary : COLORS.inkTertiary}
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
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrapper: {
    flex: 1,
    backgroundColor: Platform.OS === 'web' ? COLORS.bgOuter : COLORS.bg,
    alignItems: 'center',
  },
  phoneFrame: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 460 : undefined,
    backgroundColor: COLORS.bg,
    ...(Platform.OS === 'web'
      ? {
          borderLeftWidth: 1,
          borderRightWidth: 1,
          borderColor: COLORS.border,
          ...SHADOW,
        }
      : {}),
  },
  screenArea: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 6 : 10,
    paddingHorizontal: 4,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    position: 'relative',
  },
  tabPillActive: {
    backgroundColor: COLORS.primarySoft,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.inkTertiary,
  },
  tabLabelActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  countDot: {
    position: 'absolute',
    top: -1,
    right: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  countDotText: {
    color: COLORS.white,
    fontSize: 9,
    fontWeight: '800',
  },
});
