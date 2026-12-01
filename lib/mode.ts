import AsyncStorage from '@react-native-async-storage/async-storage';

export type AppMode = 'tv' | 'teacher';

const MODE_KEY = 'app.mode';

export async function loadMode(): Promise<AppMode | null> {
  const v = await AsyncStorage.getItem(MODE_KEY);
  return v === 'tv' || v === 'teacher' ? v : null;
}

export async function saveMode(mode: AppMode): Promise<void> {
  await AsyncStorage.setItem(MODE_KEY, mode);
}
