import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';

export default function ScanTv() {
  const theme = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ roomId?: string }>();
  const roomId = params.roomId;
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [promptRoom, setPromptRoom] = useState<{ deviceId: string; code: string } | null>(null);
  const [roomName, setRoomName] = useState('');
  const handled = useRef(false);

  const claim = async (deviceId: string, code: string, name: string) => {
    const { data: room, error: roomErr } = await supabase
      .from('rooms')
      .insert({ name })
      .select('id')
      .single();
    if (roomErr) return roomErr;
    const { error } = await supabase.rpc('claim_device', {
      p_device_id: deviceId,
      p_code: code,
      p_room_id: room.id,
    });
    return error;
  };

  const onScan = async ({ data }: { data: string }) => {
    if (handled.current) return;
    handled.current = true;
    setScanning(false);

    try {
      const parsed = JSON.parse(data);
      if (typeof parsed?.d !== 'string' || typeof parsed?.c !== 'string') throw new Error('bad format');
      // Open room-name prompt.
      setPromptRoom({ deviceId: parsed.d, code: parsed.c });
    } catch {
      setError("That QR code isn't a valid TV pairing code.");
      handled.current = false;
      setScanning(true);
    }
  };

  const confirmRoom = async () => {
    if (!promptRoom) return;
    const name = roomName.trim() || 'My Room';
    const err = await claim(promptRoom.deviceId, promptRoom.code, name);
    if (err) {
      setError(err.message);
      setPromptRoom(null);
      handled.current = false;
      setScanning(true);
      return;
    }
    router.replace('/(teacher)/home');
  };

  const s = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000' },
    camera: { flex: 1 },
    overlay: { position: 'absolute', bottom: 48, left: 24, right: 24, alignItems: 'center' },
    hintText: { color: '#fff', fontSize: 16, textAlign: 'center', marginBottom: 16, textShadowColor: '#000', textShadowRadius: 4 },
    closeBtn: { backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 12, paddingHorizontal: 20, paddingVertical: 12 },
    closeText: { color: '#fff', fontWeight: '700' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: theme.bg },
    centerText: { color: theme.text, fontSize: 16, textAlign: 'center', marginBottom: 20, lineHeight: 24 },
    btn: { backgroundColor: theme.primary, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 14 },
    btnText: { color: '#fff', fontWeight: '700' },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 },
    modalCard: { backgroundColor: theme.card, borderRadius: 16, padding: 24 },
    modalTitle: { fontSize: 20, fontWeight: '700', color: theme.text, marginBottom: 8 },
    input: {
      backgroundColor: theme.bg,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.border,
      color: theme.text,
      padding: 14,
      marginBottom: 16,
    },
  });

  if (!permission) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={s.center}>
        <Text style={s.centerText}>
          Camera permission is needed to scan the TV's QR code.
        </Text>
        <Pressable style={s.btn} onPress={requestPermission}>
          <Text style={s.btnText}>Grant permission</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={s.container}>
      {scanning ? (
        <CameraView style={s.camera} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScan} />
      ) : (
        <View style={s.center}>
          {error && <Text style={[s.centerText, { color: theme.danger }]}>{error}</Text>}
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      )}

      {scanning && (
        <View style={s.overlay}>
          <Text style={s.hintText}>Point the camera at the QR code on the TV</Text>
          <Pressable style={s.closeBtn} onPress={() => router.back()}>
            <Text style={s.closeText}>Cancel</Text>
          </Pressable>
        </View>
      )}

      <Modal visible={promptRoom !== null} transparent animationType="fade">
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <Text style={s.modalTitle}>Name this room</Text>
            <Text style={[s.centerText, { marginBottom: 16, textAlign: 'left' }]}>
              Give the classroom a name so you can find this TV later.
            </Text>
            <TextInput
              style={s.input}
              placeholder="e.g. Room 12"
              placeholderTextColor={theme.subtext}
              value={roomName}
              onChangeText={setRoomName}
              autoFocus
            />
            <Pressable style={{ backgroundColor: theme.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center' }} onPress={confirmRoom}>
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>Pair TV</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}
