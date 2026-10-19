import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ConnectionBadge } from '@/components/connection-status';
import { readerColors, waterGradient } from '@/components/reader-ui';
import { SessionProvider, useSession } from '@/state/session';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <SessionProvider>
      <RootNavigator />
    </SessionProvider>
  );
}

function RootNavigator() {
  const { status } = useSession();

  useEffect(() => {
    if (status !== 'loading') {
      SplashScreen.hideAsync();
    }
  }, [status]);

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: readerColors.background }}>
        <ActivityIndicator color={readerColors.primary} size="large" />
      </View>
    );
  }

  return (
    <>
    <StatusBar style="light" />
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: 'transparent' },
        headerBackground: () => <View style={[StyleSheet.absoluteFill, waterGradient]} />,
        headerTintColor: '#FFFFFF',
        headerTitleStyle: { fontWeight: '500', fontSize: 22 },
        headerShadowVisible: true,
        headerRight: () => (
          <View style={{ marginRight: 12 }}>
            <ConnectionBadge />
          </View>
        ),
        contentStyle: { backgroundColor: readerColors.background },
      }}>
      <Stack.Screen name="login" options={{ headerShown: false, headerRight: () => null }} />
      <Stack.Screen name="index" options={{ title: "Today's route" }} />
      <Stack.Screen name="customer/[id]" options={{ title: 'Customer' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="about" options={{ title: 'About' }} />
      <Stack.Screen name="changelog" options={{ title: 'Changelog' }} />
    </Stack>
    </>
  );
}
