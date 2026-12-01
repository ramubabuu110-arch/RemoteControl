import { Platform } from 'react-native';

type Api = {
  goHome(): Promise<string>;
  closeAllApps(): Promise<string>;
  screenOff(): Promise<string>;
  screenOn(): Promise<string>;
  powerOff(): Promise<string>;
  isAccessibilityEnabled(): boolean;
  isAdminActive(): boolean;
  openAccessibilitySettings(): void;
  requestDeviceAdmin(): void;
  requestIgnoreBattery(): void;
  startKeepAlive(): void;
};

const stub: Api = {
  goHome: async () => 'unsupported',
  closeAllApps: async () => 'unsupported',
  screenOff: async () => 'unsupported',
  screenOn: async () => 'unsupported',
  powerOff: async () => 'unsupported',
  isAccessibilityEnabled: () => false,
  isAdminActive: () => false,
  openAccessibilitySettings() {},
  requestDeviceAdmin() {},
  requestIgnoreBattery() {},
  startKeepAlive() {},
};

// Safe everywhere: falls back to the stub on web, iOS, and Expo Go
let native: Api = stub;
if (Platform.OS === 'android') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    native = require('expo-modules-core').requireNativeModule('TvControl') as Api;
  } catch {
    native = stub;
  }
}

export default native;
