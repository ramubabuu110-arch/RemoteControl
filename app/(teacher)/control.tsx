import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import {
  Home,
  XCircle,
  MonitorOff,
  MonitorPlay,
  Power,
  ArrowLeftCircle,
  Clock,
  CheckCircle2,
  XOctagon,
} from 'lucide-react-native';
import { supabase, type DbCommand, type DbDevice, type DbRoom } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';

type CommandKey = 'HOME' | 'CLOSE_APPS' | 'SCREEN_OFF' | 'SCREEN_ON' | 'POWER_OFF';

const COMMANDS: { key: CommandKey; label: string; color: string; icon: React.ComponentType<{ size: number; color: string }> }[] = [
  { key: 'HOME', label: 'Home', color: '#0F766E', icon: Home },
  { key: 'CLOSE_APPS', label: 'Close All Apps', color: '#D97706', icon: XCircle },
  { key: 'SCREEN_OFF', label: 'Screen Off', color: '#6366F1', icon: MonitorOff },
  { key: 'SCREEN_ON', label: 'Screen On', color: '#0EA5E9', icon: MonitorPlay },
  { key: 'POWER_OFF', label: 'Power Off', color: '#DC2626', icon: Power },
];

function isOnline(lastSeen: string | null): boolean {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 60000;
}

export default function TvControlScreen() {
  const theme = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ deviceId: string }>();
  const deviceId = params.deviceId;
  const [device, setDevice] = useState<DbDevice | null>(null);
  const [room, setRoom] = useState<DbRoom | null>(null);
  const [pending, setPending] = useState<Record<string, CommandKey>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [history, setHistory] = useState<DbCommand[]>([]);
  const [loading, setLoading] = useState(true);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const loadHistory = useCallback(async () => {
    const { data } = await supabase
      .from('commands')
      .select('*')
      .eq('device_id', deviceId)
      .order('created_at', { ascending: false })
      .limit(20);
    setHistory((data ?? []) as DbCommand[]);
  }, [deviceId]);

  useEffect(() => {
    (async () => {
      const { data: d } = await supabase.from('devices').select('*').eq('id', deviceId).maybeSingle();
      setDevice(d as DbDevice | null);
      if (d?.room_id) {
        const { data: r } = await supabase.from('rooms').select('*').eq('id', d.room_id).maybeSingle();
        setRoom(r as DbRoom | null);
      }
      await loadHistory();
      setLoading(false);
    })();

    const ch = supabase
      .channel(`cmd-${deviceId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'commands', filter: `device_id=eq.${deviceId}` },
        (payload) => {
          const cmd = payload.new as DbCommand;
          setPending((p) => {
            const next = { ...p };
            delete next[cmd.id];
            return next;
          });
          const label = COMMANDS.find((c) => c.key === cmd.command)?.label ?? cmd.command;
          setToast(cmd.status === 'done' ? `${label}: OK` : `${label}: failed — ${cmd.result ?? 'error'}`);
          setTimeout(() => setToast(null), 3000);
          loadHistory();
        }
      )
      .subscribe();
    channelRef.current = ch;

    return () => {
      ch.unsubscribe();
    };
  }, [deviceId, loadHistory]);

  const send = useCallback(
    async (key: CommandKey) => {
      const { data, error } = await supabase
        .from('commands')
        .insert({ device_id: deviceId, command: key, status: 'pending' })
        .select('id')
        .single();
      if (error || !data) {
        setToast('Could not send command');
        setTimeout(() => setToast(null), 3000);
        return;
      }
      setPending((p) => ({ ...p, [data.id]: key }));
    },
    [deviceId]
  );

  const press = (c: (typeof COMMANDS)[number]) => {
    if (c.key === 'POWER_OFF') {
      Alert.alert('Power off TV?', 'This will turn off the TV.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Power Off', style: 'destructive', onPress: () => send(c.key) },
      ]);
      return;
    }
    send(c.key);
  };

  const endOfClass = () => {
    Alert.alert('End of class?', 'This closes all apps, then powers off the TV.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'End of class',
        style: 'destructive',
        onPress: async () => {
          await send('CLOSE_APPS');
          await send('POWER_OFF');
        },
      },
    ]);
  };

  const allRoom = async () => {
    if (!device?.room_id) return;
    const { data: devices } = await supabase.from('devices').select('id').eq('room_id', device.room_id);
    for (const d of (devices ?? []) as { id: string }[]) {
      await supabase.from('commands').insert({ device_id: d.id, command: 'CLOSE_APPS', status: 'pending' });
    }
    setToast(`Sent to all TVs in ${room?.name ?? 'room'}`);
    setTimeout(() => setToast(null), 3000);
  };

  const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.bg },
    header: { padding: 24, paddingBottom: 8, flexDirection: 'row', alignItems: 'center' },
    title: { fontSize: 24, fontWeight: '700', color: theme.text, flex: 1 },
    sub: { fontSize: 14, color: theme.subtext, paddingHorizontal: 24, marginBottom: 8 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', padding: 16, gap: 12 },
    bigBtn: {
      flexGrow: 1,
      minWidth: '45%',
      borderRadius: 20,
      padding: 24,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
    },
    bigBtnText: { color: '#fff', fontSize: 18, fontWeight: '700' },
    endBtn: { backgroundColor: '#B91C1C', borderRadius: 16, marginHorizontal: 16, padding: 20, alignItems: 'center' },
    endBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
    allRoomBtn: { backgroundColor: theme.primary, borderRadius: 16, margin: 16, marginTop: 0, padding: 16, alignItems: 'center' },
    allRoomText: { color: '#fff', fontWeight: '700', fontSize: 15 },
    toast: {
      position: 'absolute',
      bottom: 40,
      alignSelf: 'center',
      backgroundColor: '#1F2937',
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderRadius: 999,
    },
    toastText: { color: '#fff', fontSize: 14 },
    history: { paddingHorizontal: 24, paddingBottom: 40 },
    historyTitle: { fontSize: 16, fontWeight: '700', color: theme.text, marginBottom: 8 },
    historyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
    historyText: { flex: 1, fontSize: 14, color: theme.subtext },
  });

  const busy = Object.keys(pending).length > 0;
  const online = isOnline(device?.last_seen ?? null);

  return (
    <ScrollView
      style={s.container}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={loadHistory} />}
    >
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={{ marginRight: 12 }}>
          <ArrowLeftCircle size={28} color={theme.subtext} />
        </Pressable>
        <Text style={s.title}>
          {room?.name ?? 'TV'} {device ? `· ${device.id.slice(0, 8)}` : ''}
        </Text>
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 999,
            backgroundColor: online ? theme.success : theme.border,
          }}
        >
          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{online ? 'Online' : 'Offline'}</Text>
        </View>
      </View>
      <Text style={s.sub}>{busy ? 'Sending…' : 'Tap a button to control this TV'}</Text>

      <View style={s.grid}>
        {COMMANDS.map((c) => {
          const Icon = c.icon;
          return (
            <Pressable
              key={c.key}
              style={({ pressed }) => [s.bigBtn, { backgroundColor: c.color, opacity: pressed ? 0.8 : 1 }]}
              onPress={() => press(c)}
            >
              <Icon size={36} color="#fff" />
              <Text style={s.bigBtnText}>{c.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable style={({ pressed }) => [s.endBtn, pressed && { opacity: 0.85 }]} onPress={endOfClass}>
        <Text style={s.endBtnText}>End of class</Text>
      </Pressable>

      <Pressable style={({ pressed }) => [s.allRoomBtn, pressed && { opacity: 0.85 }]} onPress={allRoom}>
        <Text style={s.allRoomText}>All TVs in room: Close All Apps</Text>
      </Pressable>

      <View style={s.history}>
        <Text style={s.historyTitle}>Recent commands</Text>
        {history.length === 0 && <Text style={s.historyText}>Nothing yet.</Text>}
        {history.slice(0, 8).map((h) => {
          const label = COMMANDS.find((c) => c.key === h.command)?.label ?? h.command;
          return (
            <View key={h.id} style={s.historyRow}>
              {h.status === 'pending' ? (
                <Clock size={16} color={theme.subtext} />
              ) : h.status === 'done' ? (
                <CheckCircle2 size={16} color={theme.success} />
              ) : (
                <XOctagon size={16} color={theme.danger} />
              )}
              <Text style={s.historyText}>
                {label} · {h.status}
                {h.result ? ` · ${h.result}` : ''}
              </Text>
            </View>
          );
        })}
      </View>

      {toast && (
        <View style={s.toast}>
          <Text style={s.toastText}>{toast}</Text>
        </View>
      )}
    </ScrollView>
  );
}
