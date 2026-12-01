import { Platform } from 'react-native';

export type TvControlResult = string;

const unsupported = (fn: string): Promise<TvControlResult> =>
  Promise.resolve(`unsupported on ${Platform.OS}: ${fn}`);

// Native module is implemented on Android; this stub covers web/iOS.
// TODO: replace with requireNativeModule('TvControl') when the native
// module lands in modules/tv-control/android.
const TvControl = {
  goHome(): Promise<TvControlResult> {
    return unsupported('goHome');
  },
  closeAllApps(): Promise<TvControlResult> {
    return unsupported('closeAllApps');
  },
  screenOff(): Promise<TvControlResult> {
    return unsupported('screenOff');
  },
  screenOn(): Promise<TvControlResult> {
    return unsupported('screenOn');
  },
  powerOff(): Promise<TvControlResult> {
    return unsupported('powerOff');
  },
  openAccessibilitySettings(): Promise<TvControlResult> {
    return unsupported('openAccessibilitySettings');
  },
  requestDeviceAdmin(): Promise<TvControlResult> {
    return unsupported('requestDeviceAdmin');
  },
  requestIgnoreBattery(): Promise<TvControlResult> {
    return unsupported('requestIgnoreBattery');
  },
  startKeepAlive(): Promise<TvControlResult> {
    return unsupported('startKeepAlive');
  },
  async isAccessibilityEnabled(): Promise<boolean> {
    return false;
  },
  async isAdminActive(): Promise<boolean> {
    return false;
  },
};

export default TvControl;
