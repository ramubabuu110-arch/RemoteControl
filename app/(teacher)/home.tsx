import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Plus, QrCode, LogOut, RefreshCw } from 'lucide-react-native';
import { useSession } from '@/lib/auth';
import { supabase, type DbDevice, type DbRoom } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';

type Row = { room: DbRoom; devices: (DbDevice & { online: boolean })[] };

function isOnline(lastSeen: string | null): boolean {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 60000;
}

export default function TeacherHome() {
  const theme = useTheme();
  const router = useRouter();
  const session = useSession();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddRoom, setShowAddRoom] = useState(false);
  const [roomName, setRoomName] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const { data: rooms } = await supabase.from('rooms').select('*').order('created_at');
    const { data: devices } = await supabase.from('devices').select('*').not('owner_id', 'is', null);
    const roomList = (rooms ?? []) as DbRoom[];
    const deviceList = (devices ?? []) as DbDevice[];
    setRows(
      roomList.map((room) => ({
        room,
        devices: deviceList
          .filter((d) => d.room_id === room.id)
          .map((d) => ({ ...d, online: isOnline(d.last_seen) })),
      }))
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const ch = supabase
      .channel('teacher-home')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'devices' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, () => load())
      .subscribe();
    return () => {
      ch.unsubscribe();
    };
  }, [load]);

  const addRoom = async () => {
    const name = roomName.trim();
    if (!name) return;
    setRoomName('');
    setShowAddRoom(false);
    await supabase.from('rooms').insert({ name });
    load();
  };

  const signOut = () => {
    supabase.auth.signOut();
    router.replace('/(teacher)/login');
  };

  const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.bg },
    header: { padding: 24, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { fontSize: 32, fontWeight: '700', color: theme.text },
    iconBtn: { padding: 12, borderRadius: 12 },
    list: { padding: 16 },
    roomCard: { backgroundColor: theme.card, borderRadius: 16, borderWidth: 1, borderColor: theme.border, marginBottom: 16, overflow: 'hidden' },
    roomHeader: { padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    roomName: { fontSize: 20, fontWeight: '700', color: theme.text },
    deviceRow: {
      borderTopWidth: 1,
      borderTopColor: theme.border,
      padding: 16,
      flexDirection: 'row',
      alignItems: 'center',
    },
    deviceName: { flex: 1, fontSize: 16, color: theme.text },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    badgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
    scanFab: {
      position: 'absolute',
      bottom: 24,
      right: 24,
      backgroundColor: theme.primary,
      borderRadius: 999,
      paddingHorizontal: 20,
      paddingVertical: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      shadowColor: '#000',
      shadowOpacity: 0.2,
      shadowRadius: 8,
      elevation: 4,
    },
    scanText: { color: '#fff', fontWeight: '700', fontSize: 16 },
    empty: { padding: 40, alignItems: 'center' },
    emptyText: { color: theme.subtext, fontSize: 15, textAlign: 'center', lineHeight: 22 },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
    modalCard: { backgroundColor: theme.card, borderRadius: 16, padding: 24 },
    modalTitle: { fontSize: 20, fontWeight: '700', color: theme.text, marginBottom: 16 },
  });

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Text style={s.title}>Classrooms</Text>
        <View style={{ flexDirection: 'row' }}>
          <Pressable style={s.iconBtn} onPress={load}>
            <RefreshCw size={24} color={theme.subtext} />
          </Pressable>
          <Pressable style={s.iconBtn} onPress={signOut}>
            <LogOut size={24} color={theme.subtext} />
          </Pressable>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={theme.primary} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.room.id}
          contentContainerStyle={s.list}
          renderItem={({ item }) => (
            <View style={s.roomCard}>
              <View style={s.roomHeader}>
                <Text style={s.roomName}>{item.room.name}</Text>
                <Pressable onPress={() => router.push({ pathname: '/(teacher)/scan', params: { roomId: item.room.id } })}>
                  <QrCode size={22} color={theme.primary} />
                </Pressable>
              </View>
              {item.devices.length === 0 ? (
                <View style={[s.deviceRow, { borderTopWidth: 1, borderTopColor: theme.border }]}>
                  <Text style={[s.deviceName, { color: theme.subtext }]}>No TVs yet — tap the QR icon to add one</Text>
                </View>
              ) : (
                item.devices.map((d) => (
                  <Pressable
                    key={d.id}
                    style={s.deviceRow}
                    onPress={() => router.push({ pathname: '/(teacher)/control', params: { deviceId: d.id } })}
                  >
                    <Text style={s.deviceName}>TV {d.id.slice(0, 8)}</Text>
                    <View style={[s.badge, { backgroundColor: d.online ? theme.success : theme.border }]}>
                      <Text style={s.badgeText}>{d.online ? 'Online' : 'Offline'}</Text>
                    </View>
                  </Pressable>
                ))
              )}
            </View>
          )}
          ListEmptyComponent={
            <View style={s.empty}>
              <Text style={s.emptyText}>
                No rooms yet. Tap the + button to create a room, then scan a TV's QR code to pair it.
              </Text>
            </View>
          }
        />
      )}

      <Pressable style={s.scanFab} onPress={() => setShowAddRoom(true)}>
        <Plus size={22} color="#fff" />
        <Text style={s.scanText}>Room</Text>
      </Pressable>

      <Modal visible={showAddRoom} transparent animationType="fade" onRequestClose={() => setShowAddRoom(false)}>
        <Pressable style={s.modalOverlay} onPress={() => setShowAddRoom(false)}>
          <Pressable style={s.modalCard} onPress={() => {}}>
            <Text style={s.modalTitle}>New room</Text>
            <TextInput
              style={[s.deviceName, {
                backgroundColor: theme.bg,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: theme.border,
                padding: 14,
                marginBottom: 16,
              }]}
              placeholder="e.g. Room 12"
              placeholderTextColor={theme.subtext}
              value={roomName}
              onChangeText={setRoomName}
              autoFocus
            />
            <Pressable
              style={{ backgroundColor: theme.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center' }}
              onPress={addRoom}
            >
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>Create</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
