import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from './context/AppContext';
import { ComposeScreen } from './screens/ComposeScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { RemindersScreen } from './screens/RemindersScreen';
import { VaultScreen } from './screens/VaultScreen';
import { COLORS, RADIUS, SHADOW } from './theme/tokens';

type TabKey = 'compose' | 'vault' | 'history' | 'reminders';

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
    label: 'Reminders',
    icon: 'notifications-outline',
    activeIcon: 'notifications',
  },
];

export function AppShell() {
  const [activeTab, setActiveTab] = useState<TabKey>('compose');
  const { history } = useApp();

  return (
    <View style={styles.outerWrapper}>
      <SafeAreaView style={styles.phoneFrame} edges={['top', 'bottom']}>
        <StatusBar style="dark" />

        <View style={styles.screenArea}>
          {activeTab === 'compose' && (
            <ComposeScreen
              onOpenAIStatus={() => setActiveTab('reminders')}
              onOpenVault={() => setActiveTab('vault')}
            />
          )}
          {activeTab === 'vault' && <VaultScreen />}
          {activeTab === 'history' && <HistoryScreen />}
          {activeTab === 'reminders' && <RemindersScreen />}
        </View>

        <View style={styles.tabBar}>
          {TABS.map((tab) => {
            const active = tab.key === activeTab;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={styles.tabItem}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <View style={[styles.tabPill, active && styles.tabPillActive]}>
                  <Ionicons
                    name={active ? tab.activeIcon : tab.icon}
                    size={20}
                    color={active ? COLORS.primary : COLORS.inkTertiary}
                  />
                  {tab.key === 'history' && history.length > 0 && (
                    <View style={styles.countDot}>
                      <Text style={styles.countDotText}>
                        {history.length > 99 ? '99+' : history.length}
                      </Text>
                    </View>
                  )}
                </View>
                <Text
                  style={[styles.tabLabel, active && styles.tabLabelActive]}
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
    paddingHorizontal: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    position: 'relative',
  },
  tabPillActive: {
    backgroundColor: COLORS.primarySoft,
  },
  tabLabel: {
    fontSize: 11,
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
    right: 4,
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
