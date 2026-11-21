import { Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { APP_CLIENT, APP_LOGO, DeveloperCredit } from '@/components/developer-credit';
import { PrimaryButton, readerColors } from '@/components/reader-ui';
import { maintenanceMessage } from '@/lib/maintenance';
import { useSession } from '@/state/session';

export function MaintenanceScreen() {
  const { signOut } = useSession();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.body}>
        <Image accessibilityLabel="AquaBill" source={APP_LOGO} style={styles.logo} resizeMode="contain" />
        <Text style={styles.brand}>AquaBill</Text>
        <Text style={styles.client}>{APP_CLIENT}</Text>
        <Text style={styles.message}>{maintenanceMessage()}</Text>
        <Text style={styles.detail}>Sign-in stays available. Readings are not saved until maintenance ends.</Text>
        <PrimaryButton label="Log out" onPress={() => signOut()} />
      </View>
      <DeveloperCredit />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    backgroundColor: readerColors.background,
    flex: 1,
  },
  body: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  logo: {
    alignSelf: 'center',
    height: 72,
    width: 72,
  },
  brand: {
    color: readerColors.text,
    fontSize: 28,
    fontWeight: '700',
    marginTop: 12,
    textAlign: 'center',
  },
  client: {
    color: readerColors.muted,
    fontSize: 15,
    marginTop: 4,
    textAlign: 'center',
  },
  message: {
    color: readerColors.text,
    fontSize: 18,
    fontWeight: '600',
    lineHeight: 26,
    marginTop: 28,
    textAlign: 'center',
  },
  detail: {
    color: readerColors.muted,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 24,
    marginTop: 12,
    textAlign: 'center',
  },
});
