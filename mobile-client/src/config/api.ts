// API Configuration
// Environment variables are set via app.config.ts at build time

import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Get config from Expo's extra config (set via environment variables)
const extra = Constants.expoConfig?.extra ?? {};

const getBaseUrl = (): string => {
  // If API_URL is set in environment, use it
  if (extra.apiUrl && extra.apiUrl !== 'http://localhost:8000') {
    return extra.apiUrl;
  }

  // Development fallbacks
  if (__DEV__) {
    if (Platform.OS === 'android') {
      // Android emulator uses 10.0.2.2 to reach host machine
      // For real device, use your computer's local IP
      return 'http://192.168.68.105:8000';
    }
    // iOS simulator and web can use localhost
    return 'http://localhost:8000';
  }

  // Production fallback (should be set via API_URL env var)
  return extra.apiUrl || 'http://localhost:8000';
};

const getApiKey = (): string => {
  return extra.apiKey || '';
};

export const API_CONFIG = {
  baseUrl: getBaseUrl(),
  apiKey: getApiKey(),
  timeout: 10000, // 10 seconds
  endpoints: {
    members: '/api/members',
    entry: '/api/entry',
    payment: '/api/payment',
    memberSummary: (id: number) => `/api/member/${id}/summary`,
  },
};

// Debug: Log config at startup (remove in production)
console.log('[API Config]', {
  baseUrl: API_CONFIG.baseUrl,
  apiKeySet: !!API_CONFIG.apiKey,
  extraConfig: extra,
});

// Helper to build full URL
export const apiUrl = (path: string): string => {
  return `${API_CONFIG.baseUrl}${path}`;
};
