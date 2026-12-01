import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { loadMode } from '@/lib/mode';
import { useTheme } from '@/lib/theme';

export default function Index() {
  const theme = useTheme();
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    loadMode().then((mode) => {
      setTarget(mode === 'tv' ? '/(tv)/main' : mode === 'teacher' ? '/(teacher)/home' : '/mode-select');
    });
  }, []);

  if (!target) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: theme.bg }}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }
  return <Redirect href={target} />;
}
