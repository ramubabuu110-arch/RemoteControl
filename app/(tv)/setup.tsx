import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Check } from 'lucide-react-native';
import TvControl from '@/modules/tv-control';
import { useTheme } from '@/lib/theme';
const FLAGS_KEY = 'tv_setup_flags';

type Ticks = { a11y: boolean; admin: boolean; battery: boolean; keepAlive: boolean };

export default function TvSetup() {
  const theme = useTheme();
  const router = useRouter();
  const [ticks, setTicks] = useState<Ticks>({ a11y: false, admin: false, battery: false, keepAlive: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

    const refresh = async () => {
    // Web/iOS preview has no native module: skip setup
    if (Platform.OS !== 'android') {
      router.replace('/(tv)/main');
      return;
    }
    const [a11y, admin] = await Promise.all([
      TvControl.isAccessibilityEnabled(),
      TvControl.isAdminActive(),
    ]);
    const raw = await AsyncStorage.getItem(FLAGS_KEY);
    const saved = raw ? JSON.parse(raw) : {};
    setTicks({ a11y, admin, battery: !!saved.battery, keepAlive: !!saved.keepAlive });
    setChecked(true);
  };

  useEffect(() => {
    refresh();
  }, []);

  const allGreen = ticks.a11y && ticks.admin && ticks.battery && ticks.keepAlive;

  useEffect(() => {
    if (checked && allGreen) {
      router.replace('/(tv)/main');
    }
  }, [checked, allGreen, router]);

    const run = async (key: keyof Ticks, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
      // Battery and keep-alive can't be detected, so remember that they were done
      if (key === 'battery' || key === 'keepAlive') {
        const raw = await AsyncStorage.getItem(FLAGS_KEY);
        const saved = raw ? JSON.parse(raw) : {};
        await AsyncStorage.setItem(FLAGS_KEY, JSON.stringify({ ...saved, [key]: true }));
      }
    } finally {
      setBusy(null);
      refresh();
    }
  };

  const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.bg, padding: 40, justifyContent: 'center' },
    title: { fontSize: 40, fontWeight: '700', color: theme.text, marginBottom: 8 },
    subtitle: { fontSize: 20, color: theme.subtext, marginBottom: 40 },
    step: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.card,
      borderRadius: 16,
      padding: 24,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: theme.border,
    },
    stepText: { flex: 1, fontSize: 24, color: theme.text, fontWeight: '600' },
    tick: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  });

  const steps: { key: keyof Ticks; label: string; action: () => Promise<unknown> }[] = [
    { key: 'a11y', label: 'Enable Accessibility', action: () => TvControl.openAccessibilitySettings() },
    { key: 'admin', label: 'Grant Device Admin', action: () => TvControl.requestDeviceAdmin() },
    { key: 'battery', label: 'Ignore Battery Optimizations', action: () => TvControl.requestIgnoreBattery() },
    { key: 'keepAlive', label: 'Start Keep-Alive Service', action: () => TvControl.startKeepAlive() },
  ];

  return (
    <View style={s.container}>
      <Text style={s.title}>TV Setup</Text>
      <Text style={s.subtitle}>Complete all four steps to continue</Text>

      {steps.map((step) => (
        <Pressable
          key={step.key}
          style={({ pressed }) => [s.step, pressed && { opacity: 0.7 }]}
          onPress={() => run(step.key, step.action)}
        >
          <Text style={s.stepText}>{step.label}</Text>
          {busy === step.key ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <View
              style={[s.tick, { backgroundColor: ticks[step.key] ? theme.success : theme.border }]}
            >
              {ticks[step.key] && <Check size={28} color="#fff" />}
            </View>
          )}
        </Pressable>
      ))}
    </View>
  );
}
