import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';

// Google Play's prominent disclosure for the Accessibility API (2026-12-05). Play requires it
// in the app, shown before the user is sent to Accessibility settings, saying what is accessed
// and how it's used, with an explicit agree step. A Privacy Policy line or the Settings
// description doesn't count. Every "Allow" for Accessibility must go through this
// (PermissionsScreen and FocusScreen). Keep the wording in step with
// DhunModeAccessibilityService.kt and the Privacy Policy: if the service starts reading
// anything else, this text has to change first.

type Props = {
  visible: boolean;
  onAgree: () => void;
  onDecline: () => void;
};

const READS = [
  'Which app is open, so apps on your blocklist are blocked.',
  'The web address in Chrome’s address bar, so websites on your blocklist are blocked.',
];

const NEVER = [
  'Read anything else on your screen, like messages, passwords or payment details.',
  'Store what it reads, or send it to DhunMode’s servers or anyone else.',
  'Do anything when no focus session is running.',
];

export default function AccessibilityDisclosure({ visible, onAgree, onDecline }: Props) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onDecline}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.badge}>
            <Text style={styles.badgeGlyph}>🛡</Text>
          </View>

          <Text style={styles.headline}>DhunMode uses Accessibility</Text>
          <Text style={styles.lead}>
            DhunMode uses Android’s Accessibility service to block websites in Chrome during a
            focus session. Please read how it’s used before you turn it on.
          </Text>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>What it reads, only during a focus session</Text>
            {READS.map(line => (
              <View key={line} style={styles.bulletRow}>
                <Text style={styles.bulletYes}>✓</Text>
                <Text style={styles.bulletText}>{line}</Text>
              </View>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>What it never does</Text>
            {NEVER.map(line => (
              <View key={line} style={styles.bulletRow}>
                <Text style={styles.bulletNo}>✕</Text>
                <Text style={styles.bulletText}>{line}</Text>
              </View>
            ))}
          </View>

          <View style={[styles.section, styles.optionalBox]}>
            <Text style={styles.sectionTitle}>It’s optional</Text>
            <Text style={styles.bodyText}>
              Apps are blocked without it, using Usage access. Some payment apps, like Google Pay,
              won’t work while it’s on. You can turn it off anytime in DhunMode’s Permissions or
              in Android Settings.
            </Text>
          </View>

          <Text style={styles.footer}>
            If you agree, Android Settings will open. Tap Downloaded apps (or Installed apps) →
            DhunMode → turn it on.
          </Text>
        </ScrollView>

        {/* Pinned outside the scroll so both choices are always on screen, even on small phones. */}
        <View style={styles.actions}>
          <Pressable style={styles.agreeButton} onPress={onAgree}>
            <Text style={styles.agreeText}>Agree and continue</Text>
          </Pressable>
          <Pressable style={styles.declineButton} onPress={onDecline}>
            <Text style={styles.declineText}>No thanks</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  scroll: { padding: 20, paddingTop: 24, paddingBottom: 8 },
  actions: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, borderTopWidth: 1, borderTopColor: colors.line },

  badge: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.brand50,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  badgeGlyph: { fontSize: 24 },

  headline: { fontSize: 26, fontWeight: '800', color: colors.ink, lineHeight: 32, letterSpacing: -0.5, marginBottom: 10 },
  lead: { fontSize: 15, color: colors.muted, lineHeight: 21, marginBottom: 20 },

  section: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, marginBottom: 12, gap: 8 },
  optionalBox: { backgroundColor: colors.warn50 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.ink, marginBottom: 2 },
  bulletRow: { flexDirection: 'row', gap: 10 },
  bulletYes: { width: 16, color: colors.brand600, fontWeight: '800', fontSize: 14 },
  bulletNo: { width: 16, color: colors.danger500, fontWeight: '800', fontSize: 14 },
  bulletText: { flex: 1, fontSize: 14, color: colors.ink, lineHeight: 20 },
  bodyText: { fontSize: 14, color: colors.ink, lineHeight: 20 },

  footer: { fontSize: 13, color: colors.muted, lineHeight: 18, marginTop: 4 },

  agreeButton: { backgroundColor: colors.brand600, borderRadius: 999, paddingVertical: 16, alignItems: 'center', marginBottom: 4 },
  agreeText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  declineButton: { borderRadius: 999, paddingVertical: 12, alignItems: 'center' },
  declineText: { color: colors.muted, fontSize: 15, fontWeight: '700' },
});
