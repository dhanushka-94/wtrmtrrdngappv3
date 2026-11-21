import { apiRequest, apiRequestPublic } from '@/api/client';
import type { AppConfig, LoginResult, ReaderUser } from '@/api/types';

type LoginInput = {
  email: string;
  password: string;
  deviceName: string;
  deviceInfo: {
    brand: string;
    model: string;
    os: string;
  };
};

export function login(input: LoginInput) {
  return apiRequest<LoginResult>('/login', {
    method: 'POST',
    body: {
      email: input.email.trim(),
      password: input.password,
      device_name: input.deviceName,
      device_info: input.deviceInfo,
    },
  });
}

export function logout(token: string) {
  return apiRequest<unknown>('/logout', { method: 'POST', token });
}

export function getProfile(token: string) {
  return apiRequest<{ user: ReaderUser; app_config?: AppConfig }>('/profile', { token });
}

export function checkToken(token: string) {
  return apiRequest<{ valid?: boolean; mobile_app_maintenance?: boolean }>('/check-token', { token });
}

export function getHealth() {
  return apiRequestPublic<{ mobile_app_maintenance?: boolean }>('/health');
}
