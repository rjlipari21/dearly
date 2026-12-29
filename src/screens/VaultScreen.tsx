import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useApp } from '../context/AppContext';
import { VAULT_CATEGORY_LABELS } from '../engine/promptBuilder';
import { triggerLightHaptic } from '../services/messaging';
import { COLORS, FONTS, RADIUS, SHADOW } from '../theme/tokens';
import type { VaultCategory } from '../types';

const CATEGORIES: VaultCategory[] = [
  'pet_name',
  'inside_joke',
  'memory',
  'favorite',
  'quirk',
  'milestone',
];

export function VaultScreen() {
  const { profile, vault, updateProfile, addVaultItem, deleteVaultItem } = useApp();

  const [newCategory, setNewCategory] = useState<VaultCategory>('memory');
  const [newText, setNewText] = useState('');
  const [filterCategory, setFilterCategory] = useState<VaultCategory | 'all'>('all');

  const filteredVault = useMemo(() => {
    if (filterCategory === 'all') return vault;
    return vault.filter((item) => item.category === filterCategory);
  }, [filterCategory, vault]);

  const handleAdd = () => {
    if (!newText.trim()) return;
    triggerLightHaptic();
    addVaultItem(newCategory, newText);
    setNewText('');
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Text style={styles.title}>Personalization Vault</Text>
        <Text style={styles.subtitle}>
          Stored strictly on this device. Dearly rotates these details so every
          message feels unmistakably yours.
        </Text>
      </View>

      {/* Her Profile Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Her Details</Text>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>HER NAME</Text>
          <TextInput
            value={profile.wifeName}
            onChangeText={(wifeName) => updateProfile({ wifeName })}
            placeholder="e.g., Hannah"
            placeholderTextColor={COLORS.inkTertiary}
            style={styles.input}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>PHONE NUMBER (FOR 1-TAP SMS / WHATSAPP)</Text>
          <TextInput
            value={profile.phoneNumber}
            onChangeText={(phoneNumber) => updateProfile({ phoneNumber })}
            placeholder="e.g., +1 555 234 5678"
            placeholderTextColor={COLORS.inkTertiary}
            keyboardType="phone-pad"
            style={styles.input}
          />
        </View>

        <View style={styles.rowFields}>
          <View style={[styles.fieldGroup, { flex: 1 }]}>
            <Text style={styles.fieldLabel}>ANNIVERSARY</Text>
            <TextInput
              value={profile.anniversaryDate}
              onChangeText={(anniversaryDate) => updateProfile({ anniversaryDate })}
              placeholder="e.g., Oct 14"
              placeholderTextColor={COLORS.inkTertiary}
              style={styles.input}
            />
          </View>
          <View style={[styles.fieldGroup, { flex: 1 }]}>
            <Text style={styles.fieldLabel}>SIGN-OFF STYLE</Text>
            <TextInput
              value={profile.yourSignOff}
              onChangeText={(yourSignOff) => updateProfile({ yourSignOff })}
              placeholder="e.g., — Yours"
              placeholderTextColor={COLORS.inkTertiary}
              style={styles.input}
            />
          </View>
        </View>

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchTitle}>Tasteful Emojis</Text>
            <Text style={styles.switchSubtitle}>
              Allow at most 1 natural emoji when it fits the tone
            </Text>
          </View>
          <Switch
            value={profile.emojisEnabled}
            onValueChange={(emojisEnabled) => updateProfile({ emojisEnabled })}
            trackColor={{ false: COLORS.borderStrong, true: COLORS.primary }}
            thumbColor={COLORS.white}
          />
        </View>
      </View>

      {/* Add Vault Detail Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Add a Personal Detail</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryScroll}
        >
          {CATEGORIES.map((cat) => {
            const meta = VAULT_CATEGORY_LABELS[cat];
            const selected = cat === newCategory;
            return (
              <Pressable
                key={cat}
                onPress={() => setNewCategory(cat)}
                style={[styles.catPill, selected && styles.catPillSelected]}
              >
                <Ionicons
                  name={meta.icon as keyof typeof Ionicons.glyphMap}
                  size={14}
                  color={selected ? COLORS.white : COLORS.inkSecondary}
                />
                <Text
                  style={[
                    styles.catPillText,
                    selected && styles.catPillTextSelected,
                  ]}
                >
                  {meta.singular}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.addRow}>
          <TextInput
            value={newText}
            onChangeText={setNewText}
            placeholder={VAULT_CATEGORY_LABELS[newCategory].placeholder}
            placeholderTextColor={COLORS.inkTertiary}
            style={[styles.input, { flex: 1 }]}
            onSubmitEditing={handleAdd}
            returnKeyType="done"
          />
          <Pressable
            onPress={handleAdd}
            disabled={!newText.trim()}
            style={({ pressed }) => [
              styles.addBtn,
              { opacity: !newText.trim() ? 0.45 : pressed ? 0.8 : 1 },
            ]}
          >
            <Ionicons name="add" size={22} color={COLORS.white} />
          </Pressable>
        </View>
      </View>

      {/* Vault List */}
      <View style={styles.listSection}>
        <View style={styles.listHeader}>
          <Text style={styles.sectionLabel}>
            SAVED DETAILS ({filteredVault.length})
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryScroll}
        >
          <Pressable
            onPress={() => setFilterCategory('all')}
            style={[
              styles.filterChip,
              filterCategory === 'all' && styles.filterChipSelected,
            ]}
          >
            <Text
              style={[
                styles.filterText,
                filterCategory === 'all' && styles.filterTextSelected,
              ]}
            >
              All ({vault.length})
            </Text>
          </Pressable>
          {CATEGORIES.map((cat) => {
            const count = vault.filter((v) => v.category === cat).length;
            if (count === 0) return null;
            const selected = filterCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setFilterCategory(cat)}
                style={[styles.filterChip, selected && styles.filterChipSelected]}
              >
                <Text
                  style={[
                    styles.filterText,
                    selected && styles.filterTextSelected,
                  ]}
                >
                  {VAULT_CATEGORY_LABELS[cat].label} ({count})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {filteredVault.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              Add pet names, inside jokes, or favorite memories above so your
              on-device AI writes texts only you could send.
            </Text>
          </View>
        ) : (
          <View style={styles.itemList}>
            {filteredVault.map((item) => {
              const meta = VAULT_CATEGORY_LABELS[item.category];
              return (
                <View key={item.id} style={styles.vaultItem}>
                  <View style={styles.vaultItemBody}>
                    <View style={styles.vaultItemMeta}>
                      <View style={styles.badge}>
                        <Ionicons
                          name={meta.icon as keyof typeof Ionicons.glyphMap}
                          size={12}
                          color={COLORS.primary}
                        />
                        <Text style={styles.badgeText}>{meta.singular}</Text>
                      </View>
                      <Text style={styles.usageText}>
                        {item.useCount === 0
                          ? 'Fresh · Not used yet'
                          : `Used ${item.useCount}x`}
                      </Text>
                    </View>
                    <Text style={styles.vaultItemText}>{item.text}</Text>
                  </View>

                  <Pressable
                    onPress={() => deleteVaultItem(item.id)}
                    hitSlop={10}
                    accessibilityLabel={`Remove ${item.text}`}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={18}
                      color={COLORS.inkTertiary}
                    />
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}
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
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 14,
    ...SHADOW,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.ink,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: COLORS.inkTertiary,
  },
  rowFields: {
    flexDirection: 'row',
    gap: 10,
  },
  input: {
    backgroundColor: '#FCF9F5',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    color: COLORS.ink,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 4,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
  },
  switchSubtitle: {
    fontSize: 12,
    color: COLORS.inkSecondary,
    marginTop: 2,
  },
  categoryScroll: {
    gap: 7,
    paddingRight: 8,
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
  },
  catPillSelected: {
    backgroundColor: COLORS.ink,
  },
  catPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  catPillTextSelected: {
    color: COLORS.white,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addBtn: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listSection: {
    gap: 10,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: COLORS.inkTertiary,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipSelected: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  filterTextSelected: {
    color: COLORS.primary,
  },
  itemList: {
    gap: 10,
  },
  vaultItem: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  vaultItemBody: {
    flex: 1,
    gap: 6,
  },
  vaultItemMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  usageText: {
    fontSize: 11,
    color: COLORS.inkTertiary,
  },
  vaultItemText: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.ink,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.inkSecondary,
    textAlign: 'center',
  },
});
