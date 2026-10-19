import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { ConnectionStrip } from '@/components/connection-status';
import { APP_BRAND, APP_CLIENT, APP_TAGLINE } from '@/components/developer-credit';
import { NoticeDialog } from '@/components/notice-dialog';
import { ErrorText, Field, materialCard, PrimaryButton, readerColors, waterGradient } from '@/components/reader-ui';
import { useSession } from '@/state/session';

export default function LoginScreen() {
  const { status, signIn, notice } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);

  async function onSubmit() {
    if (!email.trim() || password.length < 6) {
      setError('Enter your email and a password of at least 6 characters.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Login failed. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (status === 'signedIn') {
    return <Redirect href="/" />;
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.safe}>
        <View style={styles.body}>
          <View style={styles.brand}>
            <View style={[styles.mark, waterGradient]}>
              <Text style={styles.markText}>AB</Text>
            </View>
            <Text style={styles.kicker}>{APP_BRAND}</Text>
            <Text style={styles.title}>Meter reading</Text>
            <Text style={styles.tagline}>{APP_TAGLINE}</Text>
            <Text style={styles.client}>Client: {APP_CLIENT}</Text>
            <Text style={styles.subtitle}>Sign in with your reader account.</Text>
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            <View style={styles.status}>
              <ConnectionStrip />
            </View>
          </View>
          <View style={[materialCard, styles.card]}>
            <Field
              label="Email"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <Field
              label="Password"
              secureTextEntry
              autoComplete="password"
              value={password}
              onChangeText={setPassword}
            />
            <Pressable accessibilityRole="button" onPress={() => setForgotOpen(true)} style={styles.forgotButton}>
              <Text style={styles.forgot}>Forgot password?</Text>
            </Pressable>
            <ErrorText message={error} />
            <PrimaryButton label={submitting ? 'Signing in…' : 'Sign in'} disabled={submitting} onPress={onSubmit} />
          </View>
        </View>
      </KeyboardAvoidingView>
      <NoticeDialog
        title={forgotOpen ? 'Forgot password' : null}
        message={forgotOpen ? 'Contact your system administrator for this action.' : null}
        tone="info"
        onClose={() => setForgotOpen(false)}
      />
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
    paddingHorizontal: 20,
  },
  brand: {
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  mark: {
    alignItems: 'center',
    borderRadius: 16,
    height: 56,
    justifyContent: 'center',
    marginBottom: 14,
    width: 56,
  },
  markText: {
    color: readerColors.onPrimary,
    fontSize: 20,
    fontWeight: '500',
  },
  card: {
    padding: 16,
    paddingTop: 18,
  },
  kicker: {
    color: readerColors.primary,
    fontSize: 16,
    fontWeight: '700',
  },
  title: {
    color: readerColors.text,
    fontSize: 32,
    fontWeight: '400',
    marginTop: 4,
  },
  tagline: {
    color: readerColors.primary,
    fontSize: 15,
    lineHeight: 21,
    marginTop: 8,
  },
  client: {
    color: readerColors.text,
    fontSize: 15,
    fontWeight: '500',
    marginTop: 8,
  },
  subtitle: {
    color: readerColors.muted,
    fontSize: 16,
    marginBottom: 12,
    marginTop: 8,
  },
  notice: {
    color: readerColors.text,
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 12,
  },
  forgotButton: {
    alignSelf: 'flex-end',
    marginBottom: 8,
    marginTop: 4,
    minHeight: 44,
    justifyContent: 'center',
  },
  forgot: {
    color: readerColors.primary,
    fontSize: 15,
    fontWeight: '500',
  },
  status: {
    alignSelf: 'stretch',
  },
});
