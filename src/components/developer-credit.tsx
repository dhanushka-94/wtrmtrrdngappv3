import { StyleSheet, Text, View } from 'react-native';

import { readerColors } from '@/components/reader-ui';

export const APP_LOGO = require('@/assets/images/app-logo.png');
export const OLEXTO_LOGO = APP_LOGO;

export const DEVELOPER_CREDIT = 'olexto Digital Solutions (Pvt) Ltd';
export const APP_BRAND = 'AquaBill by olexto';
export const APP_TAGLINE = 'Revolutionizing Water Utility Management Through Smart Technology';
export const APP_CLIENT = 'Dunsinane Estate';
export const APP_CLIENT_ORG = 'Dunsinane Community Water Supply Unit';
export const APP_CLIENT_SCHEME = 'Scheme – A';
export const APP_CLIENT_LOCATION = 'Pundaluoya';
export const DEVELOPER_PHONE = '074 19 65 192';
export const DEVELOPER_PHONE_LINK = 'tel:+94741965192';
export const DEVELOPER_EMAIL = 'info@olexto.com';
export const DEVELOPER_WEBSITE = 'https://olexto.com';

/** Minimum time the branded splash stays visible so client/developer marks can be read. */
export const SPLASH_MIN_MS = 2200;

export function DeveloperCredit() {
  return (
    <View accessibilityRole="text" accessibilityLabel={`Developed by ${DEVELOPER_CREDIT}`} style={styles.wrap}>
      <Text style={styles.label}>Developed by</Text>
      <Text style={styles.name}>{DEVELOPER_CREDIT}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  label: {
    color: readerColors.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  name: {
    color: readerColors.text,
    fontSize: 13,
    fontWeight: '500',
    marginTop: 2,
    textAlign: 'center',
  },
});
