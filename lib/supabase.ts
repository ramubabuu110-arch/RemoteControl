import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL as string;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY as string;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

export type DbDevice = {
  id: string;
  user_id: string;
  pairing_code: string;
  owner_id: string | null;
  room_id: string | null;
  last_seen: string | null;
  created_at: string;
};

export type DbRoom = {
  id: string;
  name: string;
  user_id: string;
  created_at: string;
};

export type DbCommand = {
  id: string;
  device_id: string;
  command: string;
  status: 'pending' | 'done' | 'failed';
  result: string | null;
  created_at: string;
};
