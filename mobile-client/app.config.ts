import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'ace-checkin',
  slug: 'ace-checkin',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  newArchEnabled: true,
  splash: {
    image: './assets/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: '#ffffff',
  },
  ios: {
    supportsTablet: true,
  },
  android: {
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#ffffff',
    },
    edgeToEdgeEnabled: true,
    package: 'com.acecheckin.app',
  },
  web: {
    favicon: './assets/favicon.png',
  },
  extra: {
    // These are read from environment variables at build time
    apiUrl: process.env.API_URL || 'http://localhost:8000',
    apiKey: process.env.API_KEY || '',
    eas: {
      projectId: '369c34ef-a7e9-48e0-b589-c2732b2bb24a',
    },
  },

});
