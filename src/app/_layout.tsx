import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BrandedSplash } from '@/components/branded-splash';
import { ConnectionBadge } from '@/components/connection-status';
import { SPLASH_MIN_MS } from '@/components/developer-credit';
import { HeaderWaves } from '@/components/header-waves';
import { MaintenanceScreen } from '@/components/maintenance-screen';
import { readerColors } from '@/components/reader-ui';
import { SessionProvider, useSession } from '@/state/session';

SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 450, fade: true });

export default function RootLayout() {
  return (
    <SessionProvider>
      <RootNavigator />
    </SessionProvider>
  );
}

function RootNavigator() {
  const { status, maintenance } = useSession();
  const [minElapsed, setMinElapsed] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setMinElapsed(true), SPLASH_MIN_MS);
    return () => clearTimeout(timer);
  }, []);

  const splashReady = status !== 'loading' && minElapsed;

  useEffect(() => {
    if (splashReady) {
      SplashScreen.hideAsync();
    }
  }, [splashReady]);

  if (!splashReady) {
    return <BrandedSplash />;
  }

  if (status === 'signedIn' && maintenance) {
    return <MaintenanceScreen />;
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: 'transparent' },
          headerBackground: () => <HeaderWaves />,
          headerTintColor: '#FFFFFF',
          headerTitleAlign: 'left',
          headerBackButtonDisplayMode: 'minimal',
          headerTitleStyle: { fontWeight: '600', fontSize: 18 },
          headerShadowVisible: false,
          headerRight: () => (
            <View style={styles.headerStatus}>
              <ConnectionBadge tone="onColor" />
            </View>
          ),
          contentStyle: { backgroundColor: readerColors.background },
        }}>
        <Stack.Screen name="login" options={{ headerShown: false, headerRight: () => null }} />
        <Stack.Screen name="index" options={{ title: "Today's route" }} />
        <Stack.Screen name="customer/[id]" options={{ title: 'Customer' }} />
        <Stack.Screen name="missed" options={{ title: 'Missed readings' }} />
        <Stack.Screen name="rates" options={{ title: 'Rates' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="about" options={{ title: 'About' }} />
        <Stack.Screen name="changelog" options={{ title: 'Changelog' }} />
      </Stack>
    </>
  );
}

const styles = StyleSheet.create({
  headerStatus: {
    marginRight: 12,
  },
});
