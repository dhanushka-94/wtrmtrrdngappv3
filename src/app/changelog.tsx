import { Redirect } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { materialCard, readerColors } from '@/components/reader-ui';
import { CHANGELOG, versionLabel } from '@/lib/changelog';
import { useSession } from '@/state/session';

export default function ChangelogScreen() {
  const { status } = useSession();
  const insets = useSafeAreaInsets();

  if (status !== 'signedIn') return <Redirect href="/login" />;

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
      <Text style={styles.intro}>Each app update is listed here, newest first.</Text>
      {CHANGELOG.map((release) => (
        <View key={release.version} style={[materialCard, styles.card]}>
          <Text style={styles.version}>{versionLabel(release.version)}</Text>
          <Text style={styles.date}>{release.date}</Text>
          {release.notes.map((note) => (
            <View key={note} style={styles.noteRow}>
              <Text style={styles.bullet}>•</Text>
              <Text style={styles.note}>{note}</Text>
            </View>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
  },
  intro: {
    color: readerColors.muted,
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 12,
  },
  card: {
    marginBottom: 12,
    padding: 16,
  },
  version: {
    color: readerColors.text,
    fontSize: 22,
    fontWeight: '500',
  },
  date: {
    color: readerColors.primary,
    fontWeight: '500',
    marginTop: 2,
  },
  noteRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  bullet: {
    color: readerColors.primary,
    fontSize: 16,
    lineHeight: 22,
  },
  note: {
    color: readerColors.text,
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
  },
});
