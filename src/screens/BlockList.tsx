import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, Plus, Search, Trash2 } from 'lucide-react-native';
import { colors } from '../theme/colors';
import { CATEGORIES, type Category } from '../lib/categories';
import { normalizeDomain, siteBadge, siteLabel } from '../lib/domain';
import { groupSitesIntoRows, type Site, type SiteRow } from '../lib/siteGroups';
import { pluralize } from '../lib/text';
import { addSite as apiAddSite, type ApiSite, fetchSites, removeSite as apiRemoveSite, toggleSite as apiToggleSite } from '../api/sitesApi';
import { ApiError } from '../api/http';
import { getBlockedPackages, getInstalledApps, setBlockedPackages } from '../native/deviceAccess';

// Websites tab ports focus-mode-web's real Blocked Websites feature: same 8 quick-add
// categories (lib/categories.js, same domain lists/counts) and the same category-grouping
// rule (lib/siteGroups.js — sites added via a category collapse into one row), now wired to
// the real /api/sites (GET/POST/PATCH/DELETE) instead of local mock state.
//
// Apps tab (Phase 3b) lists real installed apps via DeviceAccessModule.getInstalledApps() —
// not react-native-my-app-list, which never autolinked (see DHUNMODE_STACK_AND_API.md §2b for
// the root cause; don't re-add it). Toggling here writes straight to on-device SharedPreferences
// (DeviceAccessModule.setBlockedPackages), which DhunModeAccessibilityService reads on every
// foreground-app change — there's no backend concept of "blocked apps" yet, only website
// domains via /api/sites, so this list and its enabled state live only on this device for now.

function toLocalSite(s: ApiSite): Site {
  return { id: s.id, domain: s.domain, enabled: s.enabled, categoryId: s.categoryId ?? undefined, createdAt: new Date(s.createdAt).getTime() };
}

function describeSitesError(err: unknown, domain?: string): string {
  if (!(err instanceof ApiError)) return 'Something went wrong. Please try again.';
  if (err.code === 'invalid_domain') return 'Enter a valid website, e.g. reddit.com';
  if (err.code === 'duplicate_site') return `${domain ?? 'That site'} is already on your list.`;
  if (err.code === 'site_limit') return err.message;
  if (err.code === 'network_error') return "Can't reach the server. Check your connection and try again.";
  return 'Something went wrong. Please try again.';
}

type AppItem = { id: string; name: string; code: string; color: string; enabled: boolean };

const APP_BADGE_COLORS = ['#0ea5e9', '#8b5cf6', '#f59e0b', '#10b981', '#ec4899', '#6366f1', '#db2777', '#dc2626'];

function appBadge(name: string): { code: string; color: string } {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return { code: name.slice(0, 2).toUpperCase(), color: APP_BADGE_COLORS[hash % APP_BADGE_COLORS.length] };
}

type Tab = 'websites' | 'apps';
type Status = 'loading' | 'loaded' | 'error';

const BlockList = () => {
  const [tab, setTab] = useState<Tab>('websites');
  const [status, setStatus] = useState<Status>('loading');
  const [sites, setSites] = useState<Site[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [appsStatus, setAppsStatus] = useState<Status>('loading');
  const [input, setInput] = useState('');
  const [listError, setListError] = useState('');
  const [listNotice, setListNotice] = useState('');
  const [query, setQuery] = useState('');
  const [pendingCategoryId, setPendingCategoryId] = useState<string | null>(null);
  const [deletingIds, setDeletingIds] = useState<Set<string>>(() => new Set());

  async function loadSites() {
    setStatus('loading');
    try {
      const apiSites = await fetchSites();
      setSites(apiSites.map(toLocalSite));
      setStatus('loaded');
    } catch {
      setStatus('error');
    }
  }

  async function loadApps() {
    setAppsStatus('loading');
    try {
      const [installed, blocked] = await Promise.all([getInstalledApps(), getBlockedPackages()]);
      const blockedSet = new Set(blocked);
      const items = installed
        .map(app => ({
          id: app.packageName,
          name: app.label,
          enabled: blockedSet.has(app.packageName),
          ...appBadge(app.label),
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
      setApps(items);
      setAppsStatus('loaded');
    } catch {
      setAppsStatus('error');
    }
  }

  function handleToggleApp(packageName: string) {
    const next = apps.map(a => (a.id === packageName ? { ...a, enabled: !a.enabled } : a));
    setApps(next);
    setBlockedPackages(next.filter(a => a.enabled).map(a => a.id)).catch(() => {});
  }

  useEffect(() => {
    loadSites();
    loadApps();
  }, []);

  const enabledCount = sites.filter(s => s.enabled).length;
  const needle = query.trim().toLowerCase();
  const rows = groupSitesIntoRows(sites);
  const visibleRows = needle
    ? rows.filter(row =>
        row.kind === 'site'
          ? row.site.domain.includes(needle) || siteLabel(row.site.domain).toLowerCase().includes(needle)
          : row.category.name.toLowerCase().includes(needle),
      )
    : rows;

  async function handleAddSite() {
    const domain = normalizeDomain(input);
    setListNotice('');
    if (!domain) {
      setListError('Enter a valid website, e.g. reddit.com');
      return;
    }
    if (sites.some(s => s.domain === domain)) {
      setListError(`${domain} is already on your list.`);
      return;
    }
    setListError('');
    try {
      const site = await apiAddSite(domain);
      setSites(prev => [...prev, toLocalSite(site)]);
      setInput('');
      setListNotice(`Added ${domain}`);
    } catch (err) {
      setListError(describeSitesError(err, domain));
    }
  }

  async function handleQuickAdd(category: Category) {
    const missing = category.sites.filter(domain => !sites.some(s => s.domain === domain));
    if (missing.length === 0 || pendingCategoryId) return;
    setListError('');
    setListNotice('');
    setPendingCategoryId(category.id);
    let added = 0;
    let hadError = false;
    for (const domain of missing) {
      try {
        const site = await apiAddSite(domain, category.id);
        setSites(prev => [...prev, toLocalSite(site)]);
        added++;
      } catch (err) {
        if (err instanceof ApiError && err.code === 'duplicate_site') continue; // raced with another add — harmless
        setListError(`Couldn't add all of ${category.name}. ${describeSitesError(err)}`);
        hadError = true;
        break;
      }
    }
    setPendingCategoryId(null);
    if (added > 0 && !hadError) setListNotice(`Added ${pluralize(added, 'website')} from ${category.name}.`);
  }

  async function handleToggleSite(id: string, nextEnabled: boolean) {
    setSites(prev => prev.map(s => (s.id === id ? { ...s, enabled: nextEnabled } : s))); // optimistic
    try {
      await apiToggleSite(id, nextEnabled);
    } catch {
      setSites(prev => prev.map(s => (s.id === id ? { ...s, enabled: !nextEnabled } : s))); // revert
      setListError("Couldn't update that website. Please try again.");
    }
  }

  async function handleToggleGroup(group: Extract<SiteRow, { kind: 'group' }>) {
    const next = !group.allEnabled;
    const ids = new Set(group.sites.map(s => s.id));
    setSites(prev => prev.map(s => (ids.has(s.id) ? { ...s, enabled: next } : s))); // optimistic
    const results = await Promise.allSettled(group.sites.map(s => apiToggleSite(s.id, next)));
    const failed = results.filter(r => r.status === 'rejected').length;
    if (failed > 0) setListError(`Couldn't update ${pluralize(failed, 'website')} in ${group.category.name}.`);
  }

  async function handleRemoveSite(id: string) {
    setDeletingIds(prev => new Set(prev).add(id));
    try {
      await apiRemoveSite(id);
      setSites(prev => prev.filter(s => s.id !== id));
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 404) setListError("Couldn't remove that website. Please try again.");
      else setSites(prev => prev.filter(s => s.id !== id)); // already gone server-side
    } finally {
      setDeletingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  function handleRemoveGroup(group: Extract<SiteRow, { kind: 'group' }>) {
    Alert.alert(`Remove ${group.category.name}?`, `This removes all ${pluralize(group.sites.length, 'website')} in this category.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const ids = group.sites.map(s => s.id);
          setDeletingIds(prev => new Set([...prev, ...ids]));
          const results = await Promise.allSettled(ids.map(id => apiRemoveSite(id)));
          setSites(prev => prev.filter(s => !ids.includes(s.id)));
          setDeletingIds(prev => {
            const next = new Set(prev);
            ids.forEach(id => next.delete(id));
            return next;
          });
          const failed = results.filter(r => r.status === 'rejected').length;
          if (failed > 0) setListError(`Couldn't remove ${pluralize(failed, 'website')} from ${group.category.name}.`);
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Blocklist</Text>
        <Text style={styles.subtext}>Blocked while a focus session is running.</Text>

        <View style={styles.tabRow}>
          <Pressable style={[styles.tab, tab === 'websites' && styles.tabActive]} onPress={() => setTab('websites')}>
            <Text style={[styles.tabText, tab === 'websites' && styles.tabTextActive]}>Websites · {sites.length}</Text>
          </Pressable>
          <Pressable style={[styles.tab, tab === 'apps' && styles.tabActive]} onPress={() => setTab('apps')}>
            <Text style={[styles.tabText, tab === 'apps' && styles.tabTextActive]}>Apps · {apps.length}</Text>
          </Pressable>
        </View>

        {tab === 'websites' ? (
          <>
            <View style={styles.card}>
              <View style={styles.addRow}>
                <TextInput
                  style={styles.addInput}
                  value={input}
                  onChangeText={text => {
                    setInput(text);
                    setListError('');
                    setListNotice('');
                  }}
                  placeholder="e.g. reddit.com"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  onSubmitEditing={handleAddSite}
                />
                <Pressable style={styles.addButton} onPress={handleAddSite}>
                  <Plus color="#fff" size={20} />
                </Pressable>
              </View>
              <Text style={[styles.helperText, listError && styles.helperTextError, listNotice && styles.helperTextNotice]}>
                {listError || listNotice || 'www. and m. versions are saved together. Duplicates are skipped.'}
              </Text>
            </View>

            <Text style={styles.sectionTitle}>Quick add by category</Text>
            <View style={styles.categoryGrid}>
              {CATEGORIES.map(category => {
                const have = category.sites.filter(domain => sites.some(s => s.domain === domain)).length;
                const done = have === category.sites.length;
                const isPending = pendingCategoryId === category.id;
                return (
                  <Pressable
                    key={category.id}
                    style={[styles.categoryCard, done && styles.categoryCardDone]}
                    onPress={() => handleQuickAdd(category)}
                    disabled={done || isPending}
                  >
                    <View style={styles.categoryCardTop}>
                      <View style={[styles.categoryIconWrap, { backgroundColor: category.tintBg }]}>
                        <category.Icon color={category.tint} size={20} />
                      </View>
                      {isPending ? (
                        <ActivityIndicator size="small" color={colors.muted} />
                      ) : done ? (
                        <Check color={colors.brand600} size={18} />
                      ) : null}
                    </View>
                    <Text style={styles.categoryName}>{category.name}</Text>
                    <Text style={styles.categoryProgress}>
                      {done ? `All ${category.sites.length} added` : `${have}/${category.sites.length} added`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.searchRow}>
              <View style={styles.searchBox}>
                <Search color={colors.muted} size={16} />
                <TextInput
                  style={styles.searchInput}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search"
                  placeholderTextColor={colors.muted}
                />
              </View>
              <Text style={styles.onCount}>{enabledCount} on</Text>
            </View>

            <View style={styles.listCard}>
              {status === 'loading' && sites.length === 0 ? (
                <Text style={styles.emptyText}>Loading your websites…</Text>
              ) : status === 'error' && sites.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <Text style={styles.emptyText}>Couldn&rsquo;t load your websites.</Text>
                  <Pressable onPress={loadSites}>
                    <Text style={styles.retryLink}>Try again</Text>
                  </Pressable>
                </View>
              ) : visibleRows.length === 0 ? (
                <Text style={styles.emptyText}>
                  {sites.length === 0 ? 'No websites yet.' : `No websites match "${query}".`}
                </Text>
              ) : (
                visibleRows.map((row, index) =>
                  row.kind === 'group' ? (
                    <View
                      key={row.key}
                      style={[
                        styles.row,
                        index > 0 && styles.rowBorder,
                        row.sites.some(s => deletingIds.has(s.id)) && styles.rowFaded,
                      ]}
                    >
                      <View style={[styles.badge, { backgroundColor: row.category.tintBg }]}>
                        <Text style={[styles.badgeText, { color: row.category.tint }]}>{row.category.badgeCode}</Text>
                      </View>
                      <View style={styles.rowText}>
                        <Text style={styles.rowTitle}>{row.category.name}</Text>
                        <Text style={styles.rowSubtext}>{pluralize(row.sites.length, 'website')}</Text>
                      </View>
                      <Switch
                        value={row.allEnabled}
                        onValueChange={() => handleToggleGroup(row)}
                        trackColor={{ false: colors.line, true: colors.brand400 }}
                        thumbColor="#fff"
                      />
                      <Pressable style={styles.deleteButton} onPress={() => handleRemoveGroup(row)}>
                        <Trash2 color={colors.muted} size={18} />
                      </Pressable>
                    </View>
                  ) : (
                    <View
                      key={row.key}
                      style={[styles.row, index > 0 && styles.rowBorder, deletingIds.has(row.site.id) && styles.rowFaded]}
                    >
                      {(() => {
                        const badge = siteBadge(row.site.domain);
                        return (
                          <View style={[styles.badge, { backgroundColor: badge.color }]}>
                            <Text style={[styles.badgeText, styles.badgeTextLight]}>{badge.code}</Text>
                          </View>
                        );
                      })()}
                      <View style={styles.rowText}>
                        <Text style={styles.rowTitle}>{row.site.domain}</Text>
                        <Text style={styles.rowSubtext}>
                          Added {new Date(row.site.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                        </Text>
                      </View>
                      <Switch
                        value={row.site.enabled}
                        onValueChange={value => handleToggleSite(row.site.id, value)}
                        trackColor={{ false: colors.line, true: colors.brand400 }}
                        thumbColor="#fff"
                      />
                      <Pressable style={styles.deleteButton} onPress={() => handleRemoveSite(row.site.id)}>
                        <Trash2 color={colors.muted} size={18} />
                      </Pressable>
                    </View>
                  ),
                )
              )}
            </View>
          </>
        ) : (
          <>
            <Text style={styles.appsNote}>
              Toggle an app on, then start a focus session — opening it shows the block screen
              while the session is active. Needs Usage access and Display over other apps (no
              Accessibility needed for apps).
            </Text>
            <View style={styles.listCard}>
              {appsStatus === 'loading' ? (
                <Text style={styles.emptyText}>Loading your apps…</Text>
              ) : appsStatus === 'error' ? (
                <View style={styles.emptyWrap}>
                  <Text style={styles.emptyText}>Couldn&rsquo;t load your installed apps.</Text>
                  <Pressable onPress={loadApps}>
                    <Text style={styles.retryLink}>Try again</Text>
                  </Pressable>
                </View>
              ) : apps.length === 0 ? (
                <Text style={styles.emptyText}>No apps found.</Text>
              ) : (
                apps.map((app, index) => (
                <View key={app.id} style={[styles.row, index > 0 && styles.rowBorder]}>
                  <View style={[styles.badge, { backgroundColor: app.color }]}>
                    <Text style={[styles.badgeText, styles.badgeTextLight]}>{app.code}</Text>
                  </View>
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle}>{app.name}</Text>
                  </View>
                  <Switch
                    value={app.enabled}
                    onValueChange={() => handleToggleApp(app.id)}
                    trackColor={{ false: colors.line, true: colors.brand400 }}
                    thumbColor="#fff"
                  />
                </View>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

export default BlockList;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  scroll: { padding: 20, paddingTop: 16, paddingBottom: 32 },

  title: { fontSize: 24, fontWeight: '800', color: colors.ink },
  subtext: { fontSize: 14, color: colors.muted, marginTop: 4, marginBottom: 20 },

  tabRow: { flexDirection: 'row', backgroundColor: '#e3e9f2', borderRadius: 14, padding: 4, marginBottom: 20 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: 11 },
  tabActive: { backgroundColor: colors.surface },
  tabText: { fontSize: 13, fontWeight: '700', color: colors.muted },
  tabTextActive: { color: colors.ink },

  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, marginBottom: 24 },
  addRow: { flexDirection: 'row', gap: 10 },
  addInput: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.ink,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.brand600,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helperText: { fontSize: 12, color: colors.muted, marginTop: 10, lineHeight: 17 },
  helperTextError: { color: colors.danger500 },
  helperTextNotice: { color: colors.brand700, fontWeight: '600' },

  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.ink, marginBottom: 12 },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 24 },
  categoryCard: {
    width: '47%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 18,
    padding: 14,
    gap: 8,
  },
  categoryCardDone: { backgroundColor: colors.brand50, borderColor: colors.brand500 },
  categoryCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  categoryIconWrap: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  categoryName: { fontSize: 14, fontWeight: '800', color: colors.ink },
  categoryProgress: { fontSize: 12, color: colors.muted },

  searchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.ink, padding: 0 },
  onCount: { fontSize: 13, color: colors.muted },

  listCard: { backgroundColor: colors.surface, borderRadius: 20, overflow: 'hidden' },
  emptyText: { fontSize: 13, color: colors.muted, textAlign: 'center', paddingVertical: 32 },
  emptyWrap: { alignItems: 'center', paddingVertical: 32, gap: 8 },
  retryLink: { fontSize: 13, fontWeight: '700', color: colors.brand600 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.line },
  rowFaded: { opacity: 0.5 },
  badge: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 11, fontWeight: '800' },
  badgeTextLight: { color: '#fff' },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 14, fontWeight: '700', color: colors.ink },
  rowSubtext: { fontSize: 12, color: colors.muted },
  deleteButton: { padding: 4 },

  appsNote: { fontSize: 13, color: colors.muted, lineHeight: 19, marginBottom: 16 },
});
