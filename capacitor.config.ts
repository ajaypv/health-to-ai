import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.example.healthpoc',
  appName: 'Health to AI',
  webDir: 'dist',
  plugins: {
    // The system splash stays up until the web overlay has painted the same picture, then hands over to it.
    SplashScreen: { launchAutoHide: false, launchFadeOutDuration: 120 },
  },
};

export default config;
