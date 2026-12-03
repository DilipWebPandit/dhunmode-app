import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { colors } from '../theme/colors';
import type { RootStackParamList } from '../navigation/types';

// Mirrors focus-mode-web/app/contact/page.jsx — same support address, same two sections.
// Kept as actual app content (not a Linking.openURL out to the website) since it's short and
// not a legal document, unlike Privacy/Terms — low risk of drifting out of sync either way.
const SUPPORT_EMAIL = 'dilip7065kumar@gmail.com';

type Props = NativeStackScreenProps<RootStackParamList, 'contactUs'>;

const ContactUsScreen = ({ navigation }: Props) => {
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.topRow}>
          <Pressable style={styles.backButton} onPress={() => navigation.goBack()}>
            <Text style={styles.backChevron}>‹</Text>
          </Pressable>
          <Text style={styles.title}>Contact</Text>
          <View style={styles.backButton} />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Get in touch</Text>
          <Text style={styles.body}>
            Questions, bug reports, or a request to delete your account and data — all of it goes to the same
            place:
          </Text>
          <Pressable onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}>
            <Text style={styles.email}>{SUPPORT_EMAIL}</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Account or data deletion</Text>
          <Text style={styles.body}>
            You can delete your account yourself, any time: Settings → Delete account. It removes your account and
            all its data right away. Can&rsquo;t sign in any more? Email the address above from the email you
            signed up with and we&rsquo;ll delete it for you.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default ContactUsScreen;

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

  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 18, marginBottom: 14, gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  body: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  email: { fontSize: 16, fontWeight: '800', color: colors.brand600 },
});
