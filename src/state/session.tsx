import * as Device from 'expo-device';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { checkToken, getHealth, getProfile, login, logout } from '@/api/auth';
import { ApiError } from '@/api/client';
import type { ReaderUser } from '@/api/types';
import { refreshTariffs } from '@/lib/billing';
import { msUntilNextColomboMidnight, todayInColombo } from '@/lib/format';
import { setMaintenance, subscribeMaintenance } from '@/lib/maintenance';
import { clearSession, loadSession, saveSession } from '@/storage/session';

type SessionStatus = 'loading' | 'signedOut' | 'signedIn';

type SessionValue = {
  status: SessionStatus;
  token: string | null;
  user: ReaderUser | null;
  notice: string | null;
  maintenance: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<ReaderUser | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [maintenance, setMaintenanceState] = useState(false);

  useEffect(() => subscribeMaintenance(setMaintenanceState), []);

  useEffect(() => {
    getHealth()
      .then((health) => {
        if (typeof health?.mobile_app_maintenance === 'boolean') setMaintenance(health.mobile_app_maintenance);
      })
      .catch(() => undefined);
  }, []);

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
        applyMaintenanceFlag(profile.app_config?.mobile_app_maintenance);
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
    applyMaintenanceFlag(result.app_config?.mobile_app_maintenance);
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
    if (token) refreshMaintenance(token, signOut);
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        arm();
        if (token) refreshMaintenance(token, signOut);
      }
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      subscription.remove();
    };
  }, [expireForNewDay, signOut, status, token]);

  const value = useMemo(
    () => ({ status, token, user, notice, maintenance, signIn, signOut }),
    [status, token, user, notice, maintenance, signIn, signOut],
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

function applyMaintenanceFlag(flag: boolean | undefined) {
  if (typeof flag === 'boolean') setMaintenance(flag);
}

function refreshMaintenance(currentToken: string, signOut: () => Promise<void>) {
  checkToken(currentToken)
    .then((data) => applyMaintenanceFlag(data?.mobile_app_maintenance))
    .catch((error) => {
      if (error instanceof ApiError && error.status === 401) signOut();
    });
}

function deviceName() {
  const name = [Device.brand, Device.modelName].filter(Boolean).join('-');
  return (name || 'android-device').slice(0, 80);
}
