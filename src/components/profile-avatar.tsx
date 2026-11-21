import { Image } from 'expo-image';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { readerColors } from '@/components/reader-ui';

type ProfileAvatarProps = {
  uri?: string | null;
  name?: string | null;
  size?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

export function ProfileAvatar({ uri, name, size = 40, style, accessibilityLabel }: ProfileAvatarProps) {
  const photo = typeof uri === 'string' ? uri.trim() : '';
  const initials = avatarInitials(name);
  const radius = size / 2;
  const fontSize = Math.max(12, Math.round(size * 0.36));

  if (photo) {
    return (
      <Image
        accessibilityLabel={accessibilityLabel ?? name ?? 'Profile photo'}
        source={{ uri: photo }}
        style={[styles.photo, { width: size, height: size, borderRadius: radius }, style]}
        contentFit="cover"
        transition={120}
      />
    );
  }

  return (
    <View
      accessibilityLabel={accessibilityLabel ?? name ?? 'Profile placeholder'}
      style={[styles.placeholder, { width: size, height: size, borderRadius: radius }, style]}>
      <Text style={[styles.initials, { fontSize, lineHeight: fontSize + 2 }]}>{initials}</Text>
    </View>
  );
}

function avatarInitials(name?: string | null) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

const styles = StyleSheet.create({
  photo: {
    backgroundColor: readerColors.surfaceContainer,
    overflow: 'hidden',
  },
  placeholder: {
    alignItems: 'center',
    backgroundColor: readerColors.primaryContainer,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initials: {
    color: readerColors.onPrimaryContainer,
    fontWeight: '700',
  },
});
