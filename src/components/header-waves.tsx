import { StyleSheet, View } from 'react-native';

import { readerColors, waterGradient } from '@/components/reader-ui';

/** Green-to-blue header with a wave along the bottom edge. */
export function HeaderWaves() {
  return (
    <View style={[StyleSheet.absoluteFill, styles.fill, waterGradient]}>
      <View pointerEvents="none" style={styles.shine} />
      <View pointerEvents="none" style={styles.waveBack} />
      <View pointerEvents="none" style={styles.waveMid} />
      <View pointerEvents="none" style={styles.waveFront} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    overflow: 'hidden',
  },
  shine: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 120,
    height: 220,
    position: 'absolute',
    right: -70,
    top: -120,
    width: 220,
  },
  waveBack: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderTopLeftRadius: 120,
    borderTopRightRadius: 180,
    bottom: -6,
    height: 28,
    left: -30,
    position: 'absolute',
    right: 46,
  },
  waveMid: {
    backgroundColor: 'rgba(210, 244, 255, 0.35)',
    borderTopLeftRadius: 160,
    borderTopRightRadius: 90,
    bottom: -8,
    height: 26,
    left: 70,
    position: 'absolute',
    right: -40,
  },
  waveFront: {
    backgroundColor: readerColors.background,
    borderTopLeftRadius: 70,
    borderTopRightRadius: 110,
    bottom: -8,
    height: 18,
    left: -12,
    position: 'absolute',
    right: -12,
  },
});
