import { Redirect } from 'expo-router';
import * as Linking from 'expo-linking';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  APP_BRAND,
  APP_CLIENT,
  APP_CLIENT_LOCATION,
  APP_CLIENT_ORG,
  APP_CLIENT_SCHEME,
  APP_LOGO,
  APP_TAGLINE,
  DEVELOPER_CREDIT,
  DEVELOPER_EMAIL,
  DEVELOPER_PHONE,
  DEVELOPER_PHONE_LINK,
  DEVELOPER_WEBSITE,
} from '@/components/developer-credit';
import { materialCard, readerColors } from '@/components/reader-ui';
import { APP_VERSION, versionLabel } from '@/lib/changelog';
import { useSession } from '@/state/session';

export default function AboutScreen() {
  const { status } = useSession();
  const insets = useSafeAreaInsets();

  if (status !== 'signedIn') return <Redirect href="/login" />;

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
      <View style={[materialCard, styles.card]}>
        <Image source={APP_LOGO} accessibilityLabel="AquaBill" style={styles.logo} resizeMode="contain" />
        <Text style={styles.brand}>{APP_BRAND}</Text>
        <Text style={styles.tagline}>{APP_TAGLINE}</Text>
        <Text style={styles.version}>{versionLabel(APP_VERSION)}</Text>
        <Text style={styles.body}>
          AquaBill is the field app for water meter reading. A reader downloads today’s route, enters the meter number, and issues a 58mm bill in English and Tamil.
        </Text>
        <Text style={styles.body}>
          The route and tariffs can stay on the phone. Readings taken without a connection wait there until Upload readings is used. One reading is kept for each meter on a calendar day. Updating the route later the same day refreshes the customer list and keeps readings that are still on this phone.
        </Text>
      </View>
      <Text style={styles.section}>Client</Text>
      <View style={[materialCard, styles.card]}>
        <Text style={styles.company}>{APP_CLIENT_ORG}</Text>
        <Text style={styles.body}>
          {APP_CLIENT_SCHEME} · {APP_CLIENT}, {APP_CLIENT_LOCATION}
        </Text>
      </View>
      <Text style={styles.section}>Developer contacts</Text>
      <View style={[materialCard, styles.card]}>
        <Text style={styles.company}>{DEVELOPER_CREDIT}</Text>
        <ContactRow label="Website" value="olexto.com" onPress={() => Linking.openURL(DEVELOPER_WEBSITE)} />
        <ContactRow label="Email" value={DEVELOPER_EMAIL} onPress={() => Linking.openURL(`mailto:${DEVELOPER_EMAIL}`)} />
        <ContactRow label="Phone" value={DEVELOPER_PHONE} onPress={() => Linking.openURL(DEVELOPER_PHONE_LINK)} />
      </View>
    </ScrollView>
  );
}

function ContactRow({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" android_ripple={{ color: readerColors.primaryContainer }} onPress={onPress} style={styles.contact}>
      <Text style={styles.contactLabel}>{label}</Text>
      <Text style={styles.contactValue}>{value}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
  },
  card: {
    padding: 16,
  },
  logo: {
    height: 96,
    marginBottom: 12,
    width: 96,
  },
  brand: {
    color: readerColors.text,
    fontSize: 24,
    fontWeight: '400',
  },
  tagline: {
    color: readerColors.primary,
    fontSize: 15,
    lineHeight: 21,
    marginTop: 6,
  },
  version: {
    color: readerColors.primary,
    fontWeight: '500',
    marginTop: 4,
  },
  body: {
    color: readerColors.muted,
    fontSize: 16,
    lineHeight: 22,
    marginTop: 12,
  },
  section: {
    color: readerColors.muted,
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.6,
    marginBottom: 8,
    marginTop: 20,
    textTransform: 'uppercase',
  },
  company: {
    color: readerColors.text,
    fontSize: 16,
    fontWeight: '500',
  },
  contact: {
    borderTopColor: readerColors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 12,
    paddingTop: 12,
  },
  contactLabel: {
    color: readerColors.muted,
    fontSize: 12,
    fontWeight: '500',
  },
  contactValue: {
    color: readerColors.primary,
    fontSize: 16,
    fontWeight: '500',
    marginTop: 2,
  },
});
