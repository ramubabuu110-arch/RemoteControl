import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';

export default function TeacherLogin() {
  const theme = useTheme();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        // Signed up; session may already exist (email confirmation off).
        router.replace('/(teacher)/home');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace('/(teacher)/home');
      }
    } catch (e: any) {
      setError(e?.message ?? 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.bg, justifyContent: 'center', padding: 24 },
    card: { backgroundColor: theme.card, borderRadius: 20, padding: 24, borderWidth: 1, borderColor: theme.border },
    title: { fontSize: 28, fontWeight: '700', color: theme.text, marginBottom: 4 },
    subtitle: { fontSize: 15, color: theme.subtext, marginBottom: 24 },
    input: {
      backgroundColor: theme.bg,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.border,
      color: theme.text,
      paddingHorizontal: 16,
      paddingVertical: 14,
      fontSize: 16,
      marginBottom: 12,
    },
    button: { backgroundColor: theme.primary, borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
    buttonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
    toggle: { marginTop: 20, alignItems: 'center' },
    toggleText: { color: theme.primary, fontSize: 15, fontWeight: '600' },
    error: { color: theme.danger, marginTop: 12, textAlign: 'center', fontSize: 14 },
  });

  return (
    <View style={s.container}>
      <View style={s.card}>
        <Text style={s.title}>{mode === 'login' ? 'Welcome back' : 'Create account'}</Text>
        <Text style={s.subtitle}>
          {mode === 'login' ? 'Sign in to control your classroom TVs' : 'Sign up with your email to get started'}
        </Text>

        <TextInput
          style={s.input}
          placeholder="Email"
          placeholderTextColor={theme.subtext}
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={s.input}
          placeholder="Password"
          placeholderTextColor={theme.subtext}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        <Pressable style={({ pressed }) => [s.button, pressed && { opacity: 0.85 }]} onPress={submit} disabled={busy}>
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={s.buttonText}>{mode === 'login' ? 'Sign in' : 'Sign up'}</Text>
          )}
        </Pressable>

        {error != null && <Text style={s.error}>{error}</Text>}

        <Pressable style={s.toggle} onPress={() => setMode(mode === 'login' ? 'signup' : 'login')}>
          <Text style={s.toggleText}>
            {mode === 'login' ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
