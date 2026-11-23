import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Lock } from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { formatCountdown } from '../lib/time';

// Full-screen "blocked during focus" takeover. Mirrors the extension's blocked.html.
// Right now the only way here is FocusScreen's own "Blocking now" preview chips, tied to
// the real running session's endsAt/attemptCount — there's no native trigger yet (that's
// Phase 3 of DHUNMODE_APP_PLAN.md: an Accessibility Service noticing a blocked app open
// and launching this screen for real). Dark palette is local to this screen on purpose —
// it's the one screen meant to look like a system interruption, not part of the app's
// normal light UI, so it doesn't belong in theme/colors.ts.
const DARK = {
  bg: '#0d241a',
  card: '#133629',
  badge: '#194432',
  accent: '#34d399',
  text: '#ffffff',
  muted: '#9fb8ac',
};

type Props = NativeStackScreenProps<RootStackParamList, 'blocked'>;

const BlockedScreen = ({ navigation, route }: Props) => {
  const { domain, endsAt, attemptCount } = route.params;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const remainingMs = Math.max(0, endsAt - now);

  // The underlying session ended while this screen was open — nothing left to block for.
  useEffect(() => {
    if (remainingMs === 0) {
      navigation.goBack();
    }
  }, [remainingMs, navigation]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <View style={styles.top}>
          <View style={styles.lockBadge}>
            <Lock color={DARK.accent} size={28} />
          </View>
          <Text style={styles.eyebrow}>BLOCKED DURING FOCUS</Text>
          <Text style={styles.domain}>{domain}</Text>
          <Text style={styles.subtext}>You chose to stay away from this for now. Back to what matters.</Text>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>Time left in this session</Text>
            <Text style={styles.cardTime}>{formatCountdown(remainingMs)}</Text>
            <Text style={styles.cardSubtext}>Attempt counted · {attemptCount} this session</Text>
          </View>
        </View>

        <View style={styles.bottom}>
          <Pressable style={styles.goBackButton} onPress={() => navigation.goBack()}>
            <Text style={styles.goBackText}>Go back</Text>
          </Pressable>
          <Pressable onPress={() => navigation.navigate('mainTabs', { screen: 'focusScreen' })}>
            <Text style={styles.openAppLink}>Open DhunMode</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
};

export default BlockedScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: DARK.bg },
  content: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 24, paddingVertical: 32 },

  top: { alignItems: 'center', marginTop: 24 },
  lockBadge: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: DARK.badge,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  eyebrow: { fontSize: 12, fontWeight: '800', color: DARK.accent, letterSpacing: 0.8, marginBottom: 8 },
  domain: { fontSize: 26, fontWeight: '800', color: DARK.text, marginBottom: 10 },
  subtext: { fontSize: 14, color: DARK.muted, textAlign: 'center', lineHeight: 20, marginBottom: 28 },

  card: { width: '100%', backgroundColor: DARK.card, borderRadius: 20, padding: 20, alignItems: 'center' },
  cardLabel: { fontSize: 13, color: DARK.muted, marginBottom: 8 },
  cardTime: { fontSize: 40, fontWeight: '800', color: DARK.text, letterSpacing: -1, marginBottom: 8 },
  cardSubtext: { fontSize: 13, color: DARK.muted },

  bottom: { alignItems: 'center', gap: 16 },
  goBackButton: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
  },
  goBackText: { fontSize: 16, fontWeight: '700', color: '#0d241a' },
  openAppLink: { fontSize: 14, fontWeight: '700', color: DARK.accent },
});
