import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useApp } from '../context/AppContext';
import { VAULT_CATEGORY_LABELS } from '../engine/promptBuilder';
import { triggerLightHaptic, triggerSuccessHaptic } from '../services/messaging';
import { useFluidTheme } from '../theme/ThemeContext';
import type { FluidTheme } from '../theme/fluidTheme';
import type { ImportantDateKind, VaultCategory } from '../types';

interface ProfileScreenProps {
  onWriteForDate: (contextText: string) => void;
}

const DATE_KINDS: Array<{
  id: ImportantDateKind;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  { id: 'anniversary', label: 'Anniversary', icon: 'heart-outline' },
  { id: 'birthday', label: 'Birthday', icon: 'gift-outline' },
  { id: 'first_met', label: 'First Met', icon: 'sparkles-outline' },
  { id: 'milestone', label: 'Milestone', icon: 'flag-outline' },
  { id: 'custom', label: 'Custom', icon: 'calendar-outline' },
];

const VAULT_CATEGORIES: VaultCategory[] = [
  'memory',
  'pet_name',
  'inside_joke',
  'favorite',
  'quirk',
  'milestone',
];

export function ProfileScreen({ onWriteForDate }: ProfileScreenProps) {
  const {
    profile,
    importantDates,
    vault,
    updateProfile,
    addImportantDate,
    deleteImportantDate,
    addVaultItem,
    deleteVaultItem,
  } = useApp();

  const { theme } = useFluidTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [showAddDate, setShowAddDate] = useState(false);
  const [dateLabel, setDateLabel] = useState('');
  const [dateValue, setDateValue] = useState('');
  const [dateNote, setDateNote] = useState('');
  const [dateKind, setDateKind] = useState<ImportantDateKind>('anniversary');

  const [momentCategory, setMomentCategory] = useState<VaultCategory>('memory');
  const [momentText, setMomentText] = useState('');
  const [momentFilter, setMomentFilter] = useState<VaultCategory | 'all'>('all');

  const filteredVault = useMemo(() => {
    if (momentFilter === 'all') return vault;
    return vault.filter((item) => item.category === momentFilter);
  }, [momentFilter, vault]);

  const handleAddDate = () => {
    if (!dateLabel.trim() || !dateValue.trim()) return;
    triggerSuccessHaptic();
    addImportantDate(dateLabel, dateValue, dateKind, dateNote);
    setDateLabel('');
    setDateValue('');
    setDateNote('');
    setShowAddDate(false);
  };

  const handleAddMoment = () => {
    if (!momentText.trim()) return;
    triggerLightHaptic();
    addVaultItem(momentCategory, momentText);
    setMomentText('');
  };

  const getKindIcon = (kind: ImportantDateKind): keyof typeof Ionicons.glyphMap =>
    DATE_KINDS.find((k) => k.id === kind)?.icon ?? 'calendar-outline';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Text style={styles.title}>Her Profile</Text>
        <Text style={styles.subtitle}>
          Personal details, important dates, and moments saved strictly on your
          phone.
        </Text>
      </View>

      {/* Section 1: Her Basics */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>About Her</Text>

        <View style={styles.field}>
          <Text style={styles.label}>NAME</Text>
          <TextInput
            value={profile.wifeName}
            onChangeText={(wifeName) => updateProfile({ wifeName })}
            placeholder="e.g., Hannah"
            placeholderTextColor={theme.colors.inkTertiary}
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>PHONE NUMBER (1-TAP TEXTING)</Text>
          <TextInput
            value={profile.phoneNumber}
            onChangeText={(phoneNumber) => updateProfile({ phoneNumber })}
            placeholder="e.g., +1 555 234 5678"
            placeholderTextColor={theme.colors.inkTertiary}
            keyboardType="phone-pad"
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>YOUR SIGN-OFF (OPTIONAL)</Text>
          <TextInput
            value={profile.yourSignOff}
            onChangeText={(yourSignOff) => updateProfile({ yourSignOff })}
            placeholder="e.g., — Always yours"
            placeholderTextColor={theme.colors.inkTertiary}
            style={styles.input}
          />
        </View>
      </View>

      {/* Section 2: Important Dates */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Important Dates</Text>
            <Text style={styles.sectionSub}>
              Anniversary, birthday &amp; milestones
            </Text>
          </View>
          <Pressable
            onPress={() => {
              triggerLightHaptic();
              setShowAddDate((prev) => !prev);
            }}
            style={styles.addToggleBtn}
          >
            <Ionicons
              name={showAddDate ? 'close' : 'add'}
              size={17}
              color={theme.colors.onPrimarySoft}
            />
            <Text style={styles.addToggleText}>
              {showAddDate ? 'Close' : 'Add Date'}
            </Text>
          </Pressable>
        </View>

        {showAddDate && (
          <View style={styles.inlineForm}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.pillRow}
            >
              {DATE_KINDS.map((k) => {
                const active = dateKind === k.id;
                return (
                  <Pressable
                    key={k.id}
                    onPress={() => {
                      setDateKind(k.id);
                      if (!dateLabel.trim() && k.id !== 'custom') {
                        setDateLabel(k.label);
                      }
                    }}
                    style={[styles.pill, active && styles.pillActive]}
                  >
                    <Ionicons
                      name={k.icon}
                      size={14}
                      color={active ? theme.colors.white : theme.colors.inkSecondary}
                    />
                    <Text
                      style={[styles.pillText, active && styles.pillTextActive]}
                    >
                      {k.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <TextInput
              value={dateLabel}
              onChangeText={setDateLabel}
              placeholder="Title (e.g., Wedding Anniversary)"
              placeholderTextColor={theme.colors.inkTertiary}
              style={styles.input}
            />
            <TextInput
              value={dateValue}
              onChangeText={setDateValue}
              placeholder="Date (e.g., October 14 or Oct 14, 2019)"
              placeholderTextColor={theme.colors.inkTertiary}
              style={styles.input}
            />
            <TextInput
              value={dateNote}
              onChangeText={setDateNote}
              placeholder="Optional memory about this date..."
              placeholderTextColor={theme.colors.inkTertiary}
              style={styles.input}
            />

            <Pressable
              onPress={handleAddDate}
              disabled={!dateLabel.trim() || !dateValue.trim()}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  opacity:
                    !dateLabel.trim() || !dateValue.trim()
                      ? 0.45
                      : pressed
                        ? 0.85
                        : 1,
                },
              ]}
            >
              <Ionicons name="checkmark" size={18} color={theme.colors.white} />
              <Text style={styles.primaryBtnText}>Save Important Date</Text>
            </Pressable>
          </View>
        )}

        {importantDates.length === 0 ? (
          <Text style={styles.emptyText}>
            Add your anniversary, her birthday, or any meaningful date.
          </Text>
        ) : (
          <View style={styles.listStack}>
            {importantDates.map((item) => (
              <View key={item.id} style={styles.dateRow}>
                <View style={styles.dateIcon}>
                  <Ionicons
                    name={getKindIcon(item.kind)}
                    size={18}
                    color={theme.colors.primary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dateTitle}>{item.label}</Text>
                  <Text style={styles.dateValue}>{item.date}</Text>
                  {item.note ? (
                    <Text style={styles.dateNote} numberOfLines={2}>
                      {item.note}
                    </Text>
                  ) : null}
                </View>
                <Pressable
                  onPress={() => {
                    triggerLightHaptic();
                    onWriteForDate(
                      `${item.label} (${item.date})${item.note ? ` — ${item.note}` : ''}`
                    );
                  }}
                  style={styles.writeTinyBtn}
                  accessibilityLabel={`Write message for ${item.label}`}
                >
                  <Ionicons
                    name="sparkles"
                    size={14}
                    color={theme.colors.onPrimarySoft}
                  />
                </Pressable>
                <Pressable
                  onPress={() => deleteImportantDate(item.id)}
                  hitSlop={8}
                  accessibilityLabel={`Delete ${item.label}`}
                >
                  <Ionicons
                    name="trash-outline"
                    size={17}
                    color={theme.colors.inkTertiary}
                  />
                </Pressable>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Section 3: Important Moments & Personalization */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Important Moments &amp; Details</Text>
        <Text style={styles.sectionSub}>
          Woven naturally into messages so every note sounds like you
        </Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillRow}
        >
          {VAULT_CATEGORIES.map((cat) => {
            const meta = VAULT_CATEGORY_LABELS[cat];
            const active = momentCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setMomentCategory(cat)}
                style={[styles.pill, active && styles.pillActive]}
              >
                <Ionicons
                  name={meta.icon as keyof typeof Ionicons.glyphMap}
                  size={14}
                  color={active ? theme.colors.white : theme.colors.inkSecondary}
                />
                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                  {meta.singular}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.addRow}>
          <TextInput
            value={momentText}
            onChangeText={setMomentText}
            placeholder={VAULT_CATEGORY_LABELS[momentCategory].placeholder}
            placeholderTextColor={theme.colors.inkTertiary}
            style={[styles.input, { flex: 1 }]}
            onSubmitEditing={handleAddMoment}
            returnKeyType="done"
          />
          <Pressable
            onPress={handleAddMoment}
            disabled={!momentText.trim()}
            style={({ pressed }) => [
              styles.addIconBtn,
              { opacity: !momentText.trim() ? 0.4 : pressed ? 0.8 : 1 },
            ]}
            accessibilityLabel="Add moment"
          >
            <Ionicons name="add" size={22} color={theme.colors.white} />
          </Pressable>
        </View>

        {/* Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillRow}
        >
          <Pressable
            onPress={() => setMomentFilter('all')}
            style={[
              styles.filterChip,
              momentFilter === 'all' && styles.filterChipActive,
            ]}
          >
            <Text
              style={[
                styles.filterText,
                momentFilter === 'all' && styles.filterTextActive,
              ]}
            >
              All ({vault.length})
            </Text>
          </Pressable>
          {VAULT_CATEGORIES.map((cat) => {
            const count = vault.filter((v) => v.category === cat).length;
            if (count === 0) return null;
            const active = momentFilter === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setMomentFilter(cat)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text
                  style={[styles.filterText, active && styles.filterTextActive]}
                >
                  {VAULT_CATEGORY_LABELS[cat].singular} ({count})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.listStack}>
          {filteredVault.map((item) => (
            <View key={item.id} style={styles.momentRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.momentCat}>
                  {VAULT_CATEGORY_LABELS[item.category].singular}
                </Text>
                <Text style={styles.momentBody}>{item.text}</Text>
              </View>
              <Pressable
                onPress={() => deleteVaultItem(item.id)}
                hitSlop={10}
                accessibilityLabel="Delete moment"
              >
                <Ionicons
                  name="trash-outline"
                  size={17}
                  color={theme.colors.inkTertiary}
                />
              </Pressable>
            </View>
          ))}
        </View>
      </View>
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
      lineHeight: 19,
      color: colors.inkSecondary,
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
    sectionTitle: {
      fontFamily: fonts.display,
      fontSize: 17,
      fontWeight: '700',
      color: colors.ink,
    },
    sectionSub: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.inkSecondary,
      marginTop: 1,
    },
    rowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    field: {
      gap: 5,
    },
    label: {
      fontFamily: fonts.body,
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.7,
      color: colors.inkTertiary,
    },
    input: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.input,
      paddingHorizontal: 14,
      minHeight: 46,
      fontFamily: fonts.body,
      fontSize: 15,
      color: colors.ink,
    },
    addToggleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      minHeight: 38,
      paddingHorizontal: 13,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySoft,
    },
    addToggleText: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '700',
      color: colors.onPrimarySoft,
    },
    inlineForm: {
      gap: 10,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.bg,
    },
    pillRow: {
      gap: 7,
      paddingRight: 4,
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      minHeight: 38,
      paddingHorizontal: 12,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceMuted,
    },
    pillActive: {
      backgroundColor: colors.primary,
    },
    pillText: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '600',
      color: colors.inkSecondary,
    },
    pillTextActive: {
      color: colors.white,
    },
    primaryBtn: {
      minHeight: 46,
      borderRadius: radius.button,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
    },
    primaryBtnText: {
      fontFamily: fonts.body,
      fontSize: 14,
      fontWeight: '700',
      color: colors.white,
    },
    emptyText: {
      fontFamily: fonts.body,
      fontSize: 13,
      color: colors.inkSecondary,
    },
    listStack: {
      gap: 10,
    },
    dateRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.md,
      padding: 12,
    },
    dateIcon: {
      width: 40,
      height: 40,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dateTitle: {
      fontFamily: fonts.body,
      fontSize: 15,
      fontWeight: '700',
      color: colors.ink,
    },
    dateValue: {
      fontFamily: fonts.body,
      fontSize: 13,
      fontWeight: '600',
      color: colors.primary,
      marginTop: 1,
    },
    dateNote: {
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.inkSecondary,
      marginTop: 2,
    },
    writeTinyBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addRow: {
      flexDirection: 'row',
      gap: 8,
      alignItems: 'center',
    },
    addIconBtn: {
      width: 46,
      height: 46,
      borderRadius: radius.button,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    filterChip: {
      minHeight: 34,
      paddingHorizontal: 12,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceMuted,
      justifyContent: 'center',
    },
    filterChipActive: {
      backgroundColor: colors.primarySoft,
    },
    filterText: {
      fontFamily: fonts.body,
      fontSize: 12,
      fontWeight: '600',
      color: colors.inkSecondary,
    },
    filterTextActive: {
      color: colors.onPrimarySoft,
      fontWeight: '700',
    },
    momentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.md,
      paddingHorizontal: 13,
      paddingVertical: 11,
    },
    momentCat: {
      fontFamily: fonts.body,
      fontSize: 11,
      fontWeight: '700',
      color: colors.primary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    momentBody: {
      fontFamily: fonts.body,
      fontSize: 14,
      lineHeight: 20,
      color: colors.ink,
      marginTop: 2,
    },
  });
}
