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
import { getOccasionMeta } from '../engine/promptBuilder';
import { computeHistoryDiversityStats } from '../engine/uniqueness';
import { copyTextMessage, openSmsComposer } from '../services/messaging';
import { COLORS, FONTS, RADIUS, SHADOW } from '../theme/tokens';

type FilterMode = 'all' | 'sent' | 'favorites';

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function HistoryScreen() {
  const {
    profile,
    history,
    toggleHistoryFavorite,
    deleteHistoryItem,
  } = useApp();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const stats = useMemo(() => computeHistoryDiversityStats(history), [history]);

  const filteredHistory = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter((item) => {
      if (filter === 'sent' && !item.sentAt) return false;
      if (filter === 'favorites' && !item.isFavorite) return false;
      if (q && !item.text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [filter, history, query]);

  const handleCopy = async (id: string, text: string) => {
    await copyTextMessage(text);
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 1800);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Uniqueness Tracker</Text>
        <Text style={styles.subtitle}>
          Every sent or copied note is indexed locally so your on-device AI
          never recycles an opening or cliché.
        </Text>
      </View>

      {/* Diversity Stats Row */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{stats.sentCount}</Text>
          <Text style={styles.statLabel}>Notes Sent</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statValue, { color: COLORS.emerald }]}>
            {stats.averageUniqueness}%
          </Text>
          <Text style={styles.statLabel}>Avg Freshness</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statValue, { color: COLORS.primary }]}>
            {stats.uniqueOpeningsRatio}%
          </Text>
          <Text style={styles.statLabel}>Unique Openers</Text>
        </View>
      </View>

      {/* Search + Filter */}
      <View style={styles.searchRow}>
        <Ionicons name="search" size={16} color={COLORS.inkTertiary} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search past notes..."
          placeholderTextColor={COLORS.inkTertiary}
          style={styles.searchInput}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery('')}>
            <Ionicons name="close-circle" size={16} color={COLORS.inkTertiary} />
          </Pressable>
        )}
      </View>

      <View style={styles.filterRow}>
        {(
          [
            { id: 'all', label: `All (${history.length})` },
            { id: 'sent', label: `Sent (${stats.sentCount})` },
            {
              id: 'favorites',
              label: `Favorites (${history.filter((h) => h.isFavorite).length})`,
            },
          ] as Array<{ id: FilterMode; label: string }>
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setFilter(tab.id)}
              style={[styles.filterPill, active && styles.filterPillActive]}
            >
              <Text
                style={[styles.filterText, active && styles.filterTextActive]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* History List */}
      {filteredHistory.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="sparkles-outline" size={28} color={COLORS.primary} />
          <Text style={styles.emptyTitle}>
            {history.length === 0
              ? 'No messages logged yet'
              : 'No notes match your filter'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {history.length === 0
              ? 'Once you send or copy a note from Compose, it appears here and powers Dearly’s repeat-prevention guard.'
              : 'Try clearing your search or switching tabs.'}
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {filteredHistory.map((item) => {
            const occasion = getOccasionMeta(item.occasion);
            return (
              <View key={item.id} style={styles.historyCard}>
                <View style={styles.cardTop}>
                  <View style={styles.tagGroup}>
                    <View style={styles.occasionTag}>
                      <Text style={styles.occasionTagText}>
                        {occasion.shortLabel}
                      </Text>
                    </View>
                    <View style={styles.scoreTag}>
                      <Text style={styles.scoreTagText}>
                        {item.uniquenessScore}% unique
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => toggleHistoryFavorite(item.id)}
                    hitSlop={8}
                  >
                    <Ionicons
                      name={item.isFavorite ? 'heart' : 'heart-outline'}
                      size={19}
                      color={item.isFavorite ? COLORS.primary : COLORS.inkTertiary}
                    />
                  </Pressable>
                </View>

                <Text style={styles.messageText}>{item.text}</Text>

                <View style={styles.cardFooter}>
                  <Text style={styles.metaText}>
                    {formatRelativeDate(item.sentAt ?? item.createdAt)}
                    {item.sentVia ? ` · via ${item.sentVia.toUpperCase()}` : ''}
                  </Text>

                  <View style={styles.cardActions}>
                    <Pressable
                      onPress={() => handleCopy(item.id, item.text)}
                      style={styles.smallBtn}
                    >
                      <Ionicons
                        name={copiedId === item.id ? 'checkmark' : 'copy-outline'}
                        size={14}
                        color={COLORS.ink}
                      />
                      <Text style={styles.smallBtnText}>
                        {copiedId === item.id ? 'Copied' : 'Copy'}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => openSmsComposer(item.text, profile.phoneNumber)}
                      style={styles.smallBtn}
                    >
                      <Ionicons
                        name="chatbubble-outline"
                        size={14}
                        color={COLORS.primary}
                      />
                    </Pressable>

                    <Pressable
                      onPress={() => deleteHistoryItem(item.id)}
                      style={styles.smallBtn}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={14}
                        color={COLORS.inkTertiary}
                      />
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      )}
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
    gap: 16,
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
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    gap: 3,
    ...SHADOW,
  },
  statValue: {
    fontSize: 21,
    fontWeight: '800',
    color: COLORS.ink,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkTertiary,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.ink,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterPillActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  filterTextActive: {
    color: COLORS.white,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 28,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.ink,
  },
  emptySubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.inkSecondary,
    textAlign: 'center',
  },
  list: {
    gap: 12,
  },
  historyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 11,
    ...SHADOW,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tagGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  occasionTag: {
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  occasionTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.ink,
  },
  scoreTag: {
    backgroundColor: COLORS.emeraldSoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  scoreTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.emerald,
  },
  messageText: {
    fontFamily: FONTS.serif,
    fontSize: 16,
    lineHeight: 24,
    color: COLORS.ink,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F2EAE1',
  },
  metaText: {
    fontSize: 11,
    color: COLORS.inkTertiary,
    flex: 1,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceMuted,
  },
  smallBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink,
  },
});
