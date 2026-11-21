import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { ConnectionBadge } from '@/components/connection-status';
import { APP_BRAND, APP_CLIENT, APP_LOGO, APP_TAGLINE, DeveloperCredit } from '@/components/developer-credit';
import { NoticeDialog } from '@/components/notice-dialog';
import { ErrorText, Field, PrimaryButton, readerColors } from '@/components/reader-ui';
import { maintenanceMessage } from '@/lib/maintenance';
import { useSession } from '@/state/session';

export default function LoginScreen() {
  const { status, signIn, notice, maintenance } = useSession();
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
          <View style={styles.panel}>
            <Image accessibilityLabel="AquaBill" source={APP_LOGO} style={styles.logo} resizeMode="contain" />
            <Text style={styles.kicker}>{APP_BRAND}</Text>
            <Text style={styles.title}>Meter reading</Text>
            <Text style={styles.client}>{APP_CLIENT}</Text>
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            {maintenance ? <Text style={styles.notice}>{maintenanceMessage()}</Text> : null}
            <View style={styles.status}>
              <ConnectionBadge />
            </View>

            <View style={styles.form}>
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

          <View style={styles.footer}>
            <Text style={styles.tagline}>{APP_TAGLINE}</Text>
            <DeveloperCredit />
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
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingTop: 24,
  },
  panel: {
    alignItems: 'center',
    alignSelf: 'center',
    flex: 1,
    justifyContent: 'center',
    maxWidth: 360,
    width: '100%',
  },
  logo: {
    height: 96,
    marginBottom: 10,
    width: 96,
  },
  kicker: {
    color: readerColors.primary,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  title: {
    color: readerColors.text,
    fontSize: 24,
    fontWeight: '400',
    marginTop: 2,
    textAlign: 'center',
  },
  client: {
    color: readerColors.muted,
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
  },
  notice: {
    color: readerColors.text,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 8,
    textAlign: 'center',
  },
  status: {
    marginBottom: 4,
    marginTop: 10,
  },
  form: {
    alignSelf: 'stretch',
    marginTop: 4,
  },
  forgotButton: {
    alignSelf: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    marginTop: -8,
    minHeight: 36,
  },
  forgot: {
    color: readerColors.primary,
    fontSize: 13,
    fontWeight: '500',
  },
  footer: {
    alignItems: 'center',
    paddingBottom: 4,
  },
  tagline: {
    color: readerColors.muted,
    fontSize: 11,
    lineHeight: 15,
    marginBottom: -4,
    paddingHorizontal: 12,
    textAlign: 'center',
  },
});
