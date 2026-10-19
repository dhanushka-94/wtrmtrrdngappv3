import * as Device from 'expo-device';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { ApiError } from '@/api/client';
import { getProfile, login, logout } from '@/api/auth';
import type { ReaderUser } from '@/api/types';
import { msUntilNextColomboMidnight, todayInColombo } from '@/lib/format';
import { clearSession, loadSession, saveSession } from '@/storage/session';
import { refreshTariffs } from '@/lib/billing';

type SessionStatus = 'loading' | 'signedOut' | 'signedIn';

type SessionValue = {
  status: SessionStatus;
  token: string | null;
  user: ReaderUser | null;
  notice: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<ReaderUser | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function restore() {
      const saved = await loadSession();
      if (!saved) {
        if (!cancelled) setStatus('signedOut');
        return;
      }
      const today = todayInColombo();
      if (saved.signedInDate && saved.signedInDate !== today) {
        await clearSession();
        if (cancelled) return;
        setToken(null);
        setUser(null);
        setNotice('You were signed out at midnight. Sign in to continue.');
        setStatus('signedOut');
        return;
      }
      if (!saved.signedInDate) {
        saved.signedInDate = today;
        await saveSession(saved);
      }

      try {
        const profile = await getProfile(saved.token);
        if (cancelled) return;
        setToken(saved.token);
        setUser(profile.user);
        setStatus('signedIn');
        refreshTariffs(saved.token).catch(() => undefined);
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401) {
          await clearSession();
          setToken(null);
          setUser(null);
          setStatus('signedOut');
          return;
        }
        setToken(saved.token);
        setUser(saved.user);
        setStatus('signedIn');
        refreshTariffs(saved.token).catch(() => undefined);
      }
    }

    restore();
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const result = await login({
      email,
      password,
      deviceName: deviceName(),
      deviceInfo: {
        brand: Device.brand ?? 'unknown',
        model: Device.modelName ?? 'device',
        os: Platform.OS,
      },
    });
    await saveSession({ token: result.token, user: result.user, signedInDate: todayInColombo() });
    setNotice(null);
    setToken(result.token);
    setUser(result.user);
    setStatus('signedIn');
    refreshTariffs(result.token).catch(() => undefined);
  }, []);

  const signOut = useCallback(async () => {
    const currentToken = token;
    setToken(null);
    setUser(null);
    setStatus('signedOut');
    await clearSession();
    if (currentToken) {
      logout(currentToken).catch(() => undefined);
    }
  }, [token]);

  const expireForNewDay = useCallback(async () => {
    setNotice('You were signed out at midnight. Sign in to continue.');
    await signOut();
  }, [signOut]);

  useEffect(() => {
    if (status !== 'signedIn') return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const arm = async () => {
      if (timer) clearTimeout(timer);
      const saved = await loadSession();
      if (cancelled || !saved?.signedInDate) return;
      if (saved.signedInDate !== todayInColombo()) {
        expireForNewDay();
        return;
      }
      const wait = msUntilNextColomboMidnight();
      timer = setTimeout(() => {
        if (!cancelled) expireForNewDay();
      }, Math.max(wait, 1000));
    };

    arm();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') arm();
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      subscription.remove();
    };
  }, [expireForNewDay, status]);

  const value = useMemo(
    () => ({ status, token, user, notice, signIn, signOut }),
    [status, token, user, notice, signIn, signOut],
  );

  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession() {
  const value = use(SessionContext);
  if (!value) {
    throw new Error('useSession must be used within SessionProvider');
  }
  return value;
}

function deviceName() {
  const name = [Device.brand, Device.modelName].filter(Boolean).join('-');
  return (name || 'android-device').slice(0, 80);
}
