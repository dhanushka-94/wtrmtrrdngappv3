import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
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
} from '@/components/developer-credit';

/** In-app splash shown after the native splash, with client and developer branding. */
export function BrandedSplash() {
  const insets = useSafeAreaInsets();
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(18)).current;
  const scale = useRef(new Animated.Value(0.88)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 640, useNativeDriver: true }),
      Animated.timing(rise, { toValue: 0, duration: 640, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 7, tension: 68, useNativeDriver: true }),
    ]).start();
    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [fade, pulse, rise, scale]);

  const barShift = pulse.interpolate({ inputRange: [0, 1], outputRange: [-36, 72] });

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View pointerEvents="none" style={styles.orbGreen} />
      <View pointerEvents="none" style={styles.orbLight} />
      <View pointerEvents="none" style={[styles.wave, { bottom: Math.max(insets.bottom, 12) + 88 }]} />

      <Animated.View
        style={[
          styles.clientBand,
          { opacity: fade, paddingTop: Math.max(insets.top, 20) + 8 },
        ]}>
        <Text style={styles.clientEyebrow}>Client</Text>
        <Text style={styles.clientOrg}>{APP_CLIENT_ORG}</Text>
        <Text style={styles.clientMeta}>
          {APP_CLIENT_SCHEME} · {APP_CLIENT}
        </Text>
        <Text style={styles.clientPlace}>{APP_CLIENT_LOCATION}</Text>
      </Animated.View>

      <Animated.View style={[styles.center, { opacity: fade, transform: [{ translateY: rise }] }]}>
        <Animated.View style={[styles.logoPlate, { transform: [{ scale }] }]}>
          <Image accessibilityLabel="AquaBill" source={APP_LOGO} style={styles.logo} resizeMode="contain" />
        </Animated.View>
        <Text style={styles.product}>AquaBill</Text>
        <Text style={styles.brandLine}>{APP_BRAND}</Text>
        <Text style={styles.tagline}>{APP_TAGLINE}</Text>
      </Animated.View>

      <Animated.View style={[styles.footer, { opacity: fade, paddingBottom: Math.max(insets.bottom, 28) }]}>
        <View style={styles.loadingTrack}>
          <Animated.View style={[styles.loadingBar, { transform: [{ translateX: barShift }] }]} />
        </View>
        <Text style={styles.devEyebrow}>Developed by</Text>
        <Text style={styles.devName}>{DEVELOPER_CREDIT}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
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
  wave: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderTopLeftRadius: 180,
    borderTopRightRadius: 120,
    height: 36,
    left: -40,
    position: 'absolute',
    right: -20,
  },
  clientBand: {
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  clientEyebrow: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  clientOrg: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    marginTop: 8,
    textAlign: 'center',
  },
  clientMeta: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 6,
    textAlign: 'center',
  },
  clientPlace: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
  },
  center: {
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
  logo: {
    height: 92,
    width: 92,
  },
  product: {
    color: '#FFFFFF',
    fontSize: 36,
    fontWeight: '600',
    letterSpacing: -0.4,
    marginTop: 20,
  },
  brandLine: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 6,
  },
  tagline: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
    maxWidth: 280,
    textAlign: 'center',
  },
  footer: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  loadingTrack: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 3,
    height: 3,
    marginBottom: 18,
    overflow: 'hidden',
    width: 72,
  },
  loadingBar: {
    backgroundColor: '#FFFFFF',
    borderRadius: 3,
    height: 3,
    width: 28,
  },
  devEyebrow: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  devName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 6,
    textAlign: 'center',
  },
});
