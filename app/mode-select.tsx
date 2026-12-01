import { Monitor, Smartphone } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { saveMode, type AppMode } from '@/lib/mode';
import { useTheme } from '@/lib/theme';

export default function ModeSelect() {
  const theme = useTheme();
  const router = useRouter();

  const choose = (m: AppMode) => {
    saveMode(m);
    router.replace(m === 'tv' ? '/(tv)/setup' : '/(teacher)/login');
  };

  const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.bg, justifyContent: 'center', padding: 24 },
    title: { fontSize: 28, fontWeight: '700', color: theme.text, textAlign: 'center', marginBottom: 8 },
    subtitle: { fontSize: 16, color: theme.subtext, textAlign: 'center', marginBottom: 40 },
    card: {
      backgroundColor: theme.card,
      borderRadius: 16,
      padding: 24,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: theme.border,
    },
    cardTitle: { fontSize: 20, fontWeight: '700', color: theme.text, marginTop: 12 },
    cardBody: { fontSize: 14, color: theme.subtext, marginTop: 4, lineHeight: 20 },
  });

  return (
    <View style={s.container}>
      <Text style={s.title}>Welcome</Text>
      <Text style={s.subtitle}>What is this device?</Text>

      <Pressable
        style={({ pressed }) => [s.card, pressed && { opacity: 0.7 }]}
        onPress={() => choose('tv')}
      >
        <Monitor size={40} color={theme.primary} />
        <Text style={s.cardTitle}>This is a TV</Text>
        <Text style={s.cardBody}>
          Set up this Android panel as a classroom TV that a teacher can control remotely.
        </Text>
      </Pressable>

      <Pressable
        style={({ pressed }) => [s.card, pressed && { opacity: 0.7 }]}
        onPress={() => choose('teacher')}
      >
        <Smartphone size={40} color={theme.primary} />
        <Text style={s.cardTitle}>This is a Teacher phone</Text>
        <Text style={s.cardBody}>
          Sign in to add TVs, group them into rooms, and send commands from your phone.
        </Text>
      </Pressable>
    </View>
  );
}
