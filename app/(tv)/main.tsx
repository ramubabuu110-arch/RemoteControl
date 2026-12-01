import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import { Settings } from 'lucide-react-native';
import TvControl from '@/modules/tv-control';
import { supabase, type DbDevice, type DbCommand, type DbRoom } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';

type Channel = ReturnType<typeof supabase.channel>;

export default function TvMain() {
  const theme = useTheme();
  const router = useRouter();
  const [device, setDevice] = useState<DbDevice | null>(null);
  const [room, setRoom] = useState<DbRoom | null>(null);
  const [ownerEmail, setOwnerEmail] = useState<string | null>(null);
  const channelRef = useRef<Channel | null>(null);
  const deviceRef = useRef<DbDevice | null>(null);
  const processed = useRef(new Set<string>());

  useEffect(() => {
    deviceRef.current = device;
  }, [device]);

  const refreshDevice = useCallback(async () => {
    const userId = (await supabase.auth.getUser()).data.user?.id;
    if (!userId) return;
    const { data, error } = await supabase
      .from('devices')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) return;
    setDevice(data ?? null);
    if (data?.room_id) {
      const { data: r } = await supabase.from('rooms').select('*').eq('id', data.room_id).maybeSingle();
      setRoom(r ?? null);
    } else {
      setRoom(null);
    }
    if (data?.owner_id) {
      // Fetch owner email via service (anonymous users can't query auth.users,
      // so we just show "Teacher" if we can't read it).
      setOwnerEmail('Teacher');
    } else {
      setOwnerEmail(null);
    }
  }, []);

  const handleCommand = useCallback(async (cmd: DbCommand) => {
    if (processed.current.has(cmd.id)) return;
    processed.current.add(cmd.id);

    let result = '';
    let status: 'done' | 'failed' = 'done';
    try {
      switch (cmd.command) {
        case 'HOME':
          result = await TvControl.goHome();
          break;
        case 'CLOSE_APPS':
          result = await TvControl.closeAllApps();
          break;
        case 'SCREEN_OFF':
          result = await TvControl.screenOff();
          break;
        case 'SCREEN_ON':
          result = await TvControl.screenOn();
          break;
        case 'POWER_OFF':
          result = await TvControl.powerOff();
          break;
        default:
          result = `unknown command: ${cmd.command}`;
          status = 'failed';
      }
    } catch (e: any) {
      result = e?.message ?? String(e);
      status = 'failed';
    }

    await supabase.from('commands').update({ status, result }).eq('id', cmd.id);
  }, []);

  const fetchPending = useCallback(async () => {
    const dev = deviceRef.current;
    if (!dev) return;
    const { data, error } = await supabase
      .from('commands')
      .select('*')
      .eq('device_id', dev.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: true });
    if (error || !data) return;
    for (const cmd of data as DbCommand[]) {
      handleCommand(cmd);
    }
  }, [handleCommand]);

  const heartbeat = useCallback(async () => {
    const dev = deviceRef.current;
    if (!dev) return;
    await supabase.from('devices').update({ last_seen: new Date().toISOString() }).eq('id', dev.id);
  }, []);

  // Bootstrap: sign in anonymously, ensure device row, subscribe realtime.
  useEffect(() => {
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let qrTimer: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      let userId = sessionData.session?.user?.id;
      if (!userId) {
        const { data: signIn } = await supabase.auth.signInAnonymously();
        userId = signIn.user?.id;
      }
      if (!userId || cancelled) return;

      const { data: existing } = await supabase
        .from('devices')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (!existing) {
        await supabase.from('devices').insert({ user_id: userId }).select().maybeSingle();
      }

      await refreshDevice();

      const ch = supabase
        .channel('tv-channel')
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'devices', filter: `user_id=eq.${userId}` },
          () => refreshDevice()
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'commands' },
          (payload) => {
            const cmd = payload.new as DbCommand;
            const dev = deviceRef.current;
            if (dev && cmd.device_id === dev.id) handleCommand(cmd);
          }
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'commands' }, (payload) => {
          // Refresh pending commands on any command change in case we missed an INSERT.
          if (payload.eventType === 'UPDATE') return;
          const cmd = payload.new as DbCommand;
          const dev = deviceRef.current;
          if (dev && cmd.device_id === dev.id) handleCommand(cmd);
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') fetchPending();
        });
      channelRef.current = ch;

      heartbeat();
      heartbeatTimer = setInterval(heartbeat, 20000);
      qrTimer = setInterval(refreshDevice, 30000);
    })();

    return () => {
      cancelled = true;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (qrTimer) clearInterval(qrTimer);
      channelRef.current?.unsubscribe();
    };
  }, [refreshDevice, handleCommand, fetchPending, heartbeat]);

  // Handle realtime auto-reconnect.
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, _s) => {});
    return () => sub.subscription.unsubscribe();
  }, []);

  const paired = device?.owner_id != null;

  const qrPayload = device ? JSON.stringify({ d: device.id, c: device.pairing_code }) : '';

  const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center', padding: 32 },
    card: {
      backgroundColor: theme.card,
      borderRadius: 32,
      padding: 40,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: theme.border,
      shadowColor: '#000',
      shadowOpacity: 0.08,
      shadowRadius: 16,
      elevation: 4,
    },
    qrWrap: { backgroundColor: '#fff', padding: 24, borderRadius: 24 },
    title: { fontSize: 40, fontWeight: '700', color: theme.text, marginTop: 32, textAlign: 'center' },
    subtitle: { fontSize: 24, color: theme.subtext, marginTop: 8, textAlign: 'center' },
    settings: { position: 'absolute', top: 40, right: 40 },
  });

  return (
    <View style={s.container}>
      <Pressable style={s.settings} onPress={() => router.push('/(tv)/setup')}>
        <Settings size={36} color={theme.subtext} />
      </Pressable>

      {device && !paired && (
        <View style={s.card}>
          <View style={s.qrWrap}>
            <QRCode value={qrPayload} size={320} />
          </View>
          <Text style={s.title}>Waiting to pair…</Text>
          <Text style={s.subtitle}>Scan this QR code from the Teacher phone app</Text>
          <Text style={[s.subtitle, { fontSize: 18, marginTop: 16, opacity: 0.6 }]}>
            Code: {device.pairing_code}
          </Text>
        </View>
      )}

      {device && paired && (
        <View style={s.card}>
          <Text style={s.title}>Paired to {ownerEmail ?? 'Teacher'}</Text>
          <Text style={s.subtitle}>Room {room?.name ?? '—'}</Text>
        </View>
      )}
    </View>
  );
}
