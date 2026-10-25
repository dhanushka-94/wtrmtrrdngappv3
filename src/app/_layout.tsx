import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConnectionBadge } from '@/components/connection-status';
import { APP_CLIENT, APP_LOGO, DEVELOPER_CREDIT } from '@/components/developer-credit';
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
    return <BrandedSplash />;
  }

  return (
    <>
    <StatusBar style="light" />
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: 'transparent' },
        headerBackground: () => <View style={[StyleSheet.absoluteFill, waterGradient]} />,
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
      <Stack.Screen name="rates" options={{ title: 'Rates' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="about" options={{ title: 'About' }} />
      <Stack.Screen name="changelog" options={{ title: 'Changelog' }} />
    </Stack>
    </>
  );
}

function BrandedSplash() {
  const insets = useSafeAreaInsets();
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(16)).current;
  const scale = useRef(new Animated.Value(0.9)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 560, useNativeDriver: true }),
      Animated.timing(rise, { toValue: 0, duration: 560, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 7, tension: 70, useNativeDriver: true }),
    ]).start();
    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [fade, pulse, rise, scale]);

  const barShift = pulse.interpolate({ inputRange: [0, 1], outputRange: [-36, 72] });

  return (
    <View style={styles.splash}>
      <StatusBar style="light" />
      <View pointerEvents="none" style={styles.orbGreen} />
      <View pointerEvents="none" style={styles.orbLight} />
      <Animated.View style={[styles.splashCenter, { opacity: fade, transform: [{ translateY: rise }] }]}>
        <Animated.View style={[styles.logoPlate, { transform: [{ scale }] }]}>
          <Image accessibilityLabel="AquaBill" source={APP_LOGO} style={styles.splashLogo} resizeMode="contain" />
        </Animated.View>
        <Text style={styles.splashName}>AquaBill</Text>
        <View style={styles.clientChip}>
          <Text style={styles.splashClient}>{APP_CLIENT}</Text>
        </View>
      </Animated.View>
      <Animated.View style={[styles.splashFooter, { opacity: fade, paddingBottom: Math.max(insets.bottom, 32) }]}>
        <View style={styles.loadingTrack}>
          <Animated.View style={[styles.loadingBar, { transform: [{ translateX: barShift }] }]} />
        </View>
        <Text style={styles.splashCredit}>Developed by</Text>
        <Text style={styles.splashCompany}>{DEVELOPER_CREDIT}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  headerStatus: {
    marginRight: 12,
  },
  splash: {
    backgroundColor: '#0F6F8C',
    flex: 1,
    overflow: 'hidden',
  },
  orbGreen: {
    backgroundColor: 'rgba(30, 155, 98, 0.55)',
    borderRadius: 180,
    height: 360,
    left: -110,
    position: 'absolute',
    top: -130,
    width: 360,
  },
  orbLight: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 160,
    bottom: 40,
    height: 320,
    position: 'absolute',
    right: -120,
    width: 320,
  },
  splashCenter: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  logoPlate: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderColor: 'rgba(255,255,255,0.32)',
    borderRadius: 36,
    borderWidth: 1,
    height: 132,
    justifyContent: 'center',
    width: 132,
  },
  splashLogo: {
    height: 92,
    width: 92,
  },
  splashName: {
    color: '#FFFFFF',
    fontSize: 36,
    fontWeight: '600',
    letterSpacing: -0.4,
    marginTop: 22,
  },
  clientChip: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 16,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  splashClient: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  splashFooter: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  loadingTrack: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 3,
    height: 3,
    marginBottom: 22,
    overflow: 'hidden',
    width: 72,
  },
  loadingBar: {
    backgroundColor: '#FFFFFF',
    borderRadius: 3,
    height: 3,
    width: 28,
  },
  splashCredit: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  splashCompany: {
    color: '#FFFFFF',
    fontSize: 14,
    marginTop: 6,
    textAlign: 'center',
  },
});
