import { Platform, Pressable, StyleSheet, Text, TextInput, type TextInputProps, type ViewStyle } from 'react-native';

/** Light water theme: green flowing into blue. */
export const readerColors = {
  green: '#1E9B62',
  blue: '#1A7CAD',
  primary: '#168A86',
  onPrimary: '#FFFFFF',
  primaryContainer: '#D8F6EE',
  onPrimaryContainer: '#06483F',
  background: '#F3FAF7',
  surface: '#F3FAF7',
  surfaceContainer: '#E4F3EE',
  card: '#FFFFFF',
  text: '#123038',
  muted: '#3E5C62',
  line: '#C5DDD6',
  danger: '#BA1A1A',
  dangerContainer: '#FFDAD6',
  ok: '#1B7A3A',
  okContainer: '#D7F5E3',
  warning: '#8C5000',
  warningContainer: '#FFDCC2',
};

export const waterGradient = {
  backgroundColor: readerColors.primary,
  backgroundImage: 'linear-gradient(100deg, #1E9B62 0%, #1A9A8A 48%, #1A7CAD 100%)',
} as const;

export const materialCard: ViewStyle = {
  backgroundColor: readerColors.card,
  borderColor: readerColors.line,
  borderRadius: 12,
  borderWidth: StyleSheet.hairlineWidth,
  ...Platform.select({
    android: { elevation: 1 },
    ios: {
      shadowColor: readerColors.text,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.08,
      shadowRadius: 2,
    },
    default: {},
  }),
};

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={readerColors.muted}
        accessibilityLabel={label}
        style={styles.input}
        {...props}
      />
    </>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: 'rgba(255,255,255,0.24)' }}
      style={({ pressed }) => [styles.button, waterGradient, pressed && styles.buttonPressed, disabled && styles.buttonDisabled]}>
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>
  );
}

export function ErrorText({ message }: { message: string | null }) {
  if (!message) return null;
  return <Text style={styles.error}>{message}</Text>;
}

const styles = StyleSheet.create({
  label: {
    color: readerColors.muted,
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  input: {
    backgroundColor: readerColors.card,
    borderColor: readerColors.muted,
    borderRadius: 4,
    borderWidth: 1,
    color: readerColors.text,
    fontSize: 16,
    marginBottom: 16,
    minHeight: 56,
    paddingHorizontal: 16,
  },
  button: {
    alignItems: 'center',
    borderRadius: 20,
    elevation: 0,
    justifyContent: 'center',
    minHeight: 40,
    overflow: 'hidden',
    paddingHorizontal: 24,
  },
  buttonPressed: {
    opacity: 0.92,
  },
  buttonDisabled: {
    opacity: 0.38,
  },
  buttonLabel: {
    color: readerColors.onPrimary,
    fontSize: 14,
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  error: {
    color: readerColors.danger,
    fontSize: 14,
    marginBottom: 12,
  },
});
