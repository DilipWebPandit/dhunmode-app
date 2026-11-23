import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { colors } from '../theme/colors';
import type { RootStackParamList } from '../navigation/types';

// Reached from Settings' Help & About row. Content is adapted from
// focus-mode-web/components/landing/Faq.jsx, not copy-pasted — that version is written from
// the Chrome extension's perspective (mentions Incognito windows, "the extension" by name),
// which doesn't map cleanly onto this app's own mechanism (Accessibility Service, not a
// content script). Only questions true for the app specifically are included; the one about
// Incognito behavior was dropped rather than guessed, since it's never been verified here.

const FAQS: { q: string; a: string }[] = [
  {
    q: 'What does DhunMode block?',
    a: 'Installed apps (like the YouTube or Instagram app) and, in Chrome, specific websites you add to your blocklist — both only while a focus session is running.',
  },
  {
    q: 'Can I end a session early?',
    a: "You can cancel a regular session if you really need to — it's marked Cancelled in your history, so you stay honest with yourself. Strict Focus sessions can't be ended early; only the timer can stop them.",
  },
  {
    q: 'Which browsers are supported for website blocking?',
    a: "Chrome, for now. App blocking isn't limited to a specific browser, since it works at the app level rather than inside one.",
  },
  {
    q: 'Do I need an account?',
    a: 'Yes — your account is what syncs your blocklist and session history between this app, the website dashboard, and the Chrome extension.',
  },
  {
    q: 'What do you do with my browsing data?',
    a: 'We only store the domain and time of a blocked attempt — never full URLs or your browsing history — and only while a focus session is actively running. Those records are deleted automatically after 90 days. Full details are in the Privacy Policy.',
  },
  {
    q: 'Is DhunMode free?',
    a: 'Yes — DhunMode is free to use.',
  },
];

type Props = NativeStackScreenProps<RootStackParamList, 'faq'>;

const FaqScreen = ({ navigation }: Props) => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.topRow}>
          <Pressable style={styles.backButton} onPress={() => navigation.goBack()}>
            <Text style={styles.backChevron}>‹</Text>
          </Pressable>
          <Text style={styles.title}>FAQ</Text>
          <View style={styles.backButton} />
        </View>

        <View style={styles.list}>
          {FAQS.map((item, index) => {
            const open = openIndex === index;
            return (
              <Pressable
                key={item.q}
                style={styles.card}
                onPress={() => setOpenIndex(open ? null : index)}
              >
                <View style={styles.cardHeader}>
                  <Text style={styles.question}>{item.q}</Text>
                  <Text style={styles.chevron}>{open ? '−' : '+'}</Text>
                </View>
                {open && <Text style={styles.answer}>{item.a}</Text>}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default FaqScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  scroll: { padding: 20, paddingTop: 12, paddingBottom: 32 },

  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backChevron: { fontSize: 22, color: colors.ink, marginTop: -2 },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },

  list: { gap: 10 },
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 16 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  question: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  chevron: { fontSize: 18, fontWeight: '700', color: colors.muted },
  answer: { fontSize: 14, color: colors.muted, lineHeight: 20, marginTop: 10 },
});
