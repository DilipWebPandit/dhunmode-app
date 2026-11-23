import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { colors } from '../theme/colors';
import { dayKey, formatClockTime, formatDayHeader } from '../lib/time';
import { pluralize } from '../lib/text';
import { type ApiFocusSession, getHistory } from '../api/focusApi';
import { getTodayStats, type TodayStats } from '../api/statsApi';

// Tab 3 of MainTabNavigator. Real data now (2026-11-12) — getHistory() already excludes
// open (active/paused) sessions server-side (listHistory's `open: { $ne: true }` filter), so
// every session returned here is already finished; no client-side status filtering needed
// beyond the Completed/Cancelled toggle itself. Today's stat row reuses /api/stats/today
// (same endpoint FocusScreen's Today card uses) rather than re-deriving "today" from this
// page of history, since that's already correct against the user's own timezone server-side
// and wouldn't be if this list were ever paginated down the line.

type Filter = 'all' | 'completed' | 'cancelled';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

type DayGroup = { key: string; label: string; sessions: ApiFocusSession[] };

function groupByDay(sessions: ApiFocusSession[]): DayGroup[] {
  const sorted = [...sessions].sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  const groups: DayGroup[] = [];
  for (const session of sorted) {
    const startedAtMs = new Date(session.startedAt).getTime();
    const key = dayKey(startedAtMs);
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.sessions.push(session);
    } else {
      groups.push({ key, label: formatDayHeader(startedAtMs), sessions: [session] });
    }
  }
  return groups;
}

const History = () => {
  const [sessions, setSessions] = useState<ApiFocusSession[]>([]);
  const [today, setToday] = useState<TodayStats | null>(null);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [filter, setFilter] = useState<Filter>('all');

  const refresh = useCallback(async () => {
    const [historyRes, todayRes] = await Promise.all([getHistory(100), getTodayStats()]);
    setSessions(historyRes.sessions);
    setToday(todayRes);
  }, []);

  // Refetches on every tab focus, not just first mount — same reason as FocusScreen's
  // identical pattern: a session that just ended on the Focus tab should show up here
  // immediately, not only after a full app restart.
  useFocusEffect(
    useCallback(() => {
      refresh()
        .then(() => setStatus('loaded'))
        .catch(() => setStatus(prev => (prev === 'loading' ? 'error' : prev)));
    }, [refresh]),
  );

  const filtered = filter === 'all' ? sessions : sessions.filter(s => s.status === filter);
  const groups = useMemo(() => groupByDay(filtered), [filtered]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>History</Text>
        <Text style={styles.subtext}>Every session you&rsquo;ve started.</Text>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Today&rsquo;s focus</Text>
            <Text style={styles.statValue}>{today ? Math.round(today.focusMs / 60000) : 0}m</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Sessions</Text>
            <Text style={styles.statValue}>{today?.sessions ?? 0}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Blocked</Text>
            <Text style={styles.statValue}>{today?.blockedAttempts ?? 0}</Text>
          </View>
        </View>

        <View style={styles.filterRow}>
          {FILTERS.map(option => {
            const active = option.key === filter;
            return (
              <Pressable
                key={option.key}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setFilter(option.key)}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {status === 'loading' && sessions.length === 0 ? (
          <ActivityIndicator color={colors.brand600} style={styles.loadingSpinner} />
        ) : status === 'error' && sessions.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>Couldn&rsquo;t load your history.</Text>
            <Pressable onPress={() => refresh().then(() => setStatus('loaded')).catch(() => setStatus('error'))}>
              <Text style={styles.retryLink}>Try again</Text>
            </Pressable>
          </View>
        ) : groups.length === 0 ? (
          <Text style={styles.emptyText}>
            {filter === 'all' ? 'No sessions yet.' : `No ${filter} sessions yet.`}
          </Text>
        ) : (
          groups.map(group => (
            <View key={group.key} style={styles.group}>
              <Text style={styles.dayLabel}>{group.label}</Text>
              <View style={styles.listCard}>
                {group.sessions.map((session, index) => (
                  <View key={session.id} style={[styles.row, index > 0 && styles.rowBorder]}>
                    <View style={styles.rowText}>
                      <Text style={styles.rowTime}>{formatClockTime(new Date(session.startedAt).getTime())}</Text>
                      <Text style={styles.rowSubtext}>
                        {Math.round(session.durationMs / 60000)} min ·{' '}
                        {pluralize(session.blockedAttempts, 'blocked attempt')}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        session.status === 'completed' ? styles.statusPillCompleted : styles.statusPillCancelled,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          session.status === 'completed'
                            ? styles.statusPillTextCompleted
                            : styles.statusPillTextCancelled,
                        ]}
                      >
                        {session.status === 'completed' ? 'Completed' : 'Cancelled'}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

export default History;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  scroll: { padding: 20, paddingTop: 16, paddingBottom: 32 },

  title: { fontSize: 24, fontWeight: '800', color: colors.ink },
  subtext: { fontSize: 14, color: colors.muted, marginTop: 4, marginBottom: 20 },

  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  statCard: { flex: 1, backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 4 },
  statLabel: { fontSize: 12, color: colors.muted },
  statValue: { fontSize: 20, fontWeight: '800', color: colors.ink },

  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  filterPill: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  filterPillActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  filterText: { fontSize: 13, fontWeight: '700', color: colors.ink },
  filterTextActive: { color: '#fff' },

  loadingSpinner: { marginTop: 32 },
  emptyText: { fontSize: 13, color: colors.muted, textAlign: 'center', paddingVertical: 32 },
  emptyWrap: { alignItems: 'center', paddingVertical: 32, gap: 8 },
  retryLink: { fontSize: 13, fontWeight: '700', color: colors.brand600 },

  group: { marginBottom: 20 },
  dayLabel: { fontSize: 13, fontWeight: '700', color: colors.muted, marginBottom: 10 },

  listCard: { backgroundColor: colors.surface, borderRadius: 20, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.line },
  rowText: { flex: 1, gap: 2 },
  rowTime: { fontSize: 15, fontWeight: '700', color: colors.ink },
  rowSubtext: { fontSize: 12, color: colors.muted },

  statusPill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  statusPillCompleted: { backgroundColor: colors.brand50 },
  statusPillCancelled: { backgroundColor: colors.danger50 },
  statusPillText: { fontSize: 12, fontWeight: '700' },
  statusPillTextCompleted: { color: colors.brand600 },
  statusPillTextCancelled: { color: colors.danger500 },
});
