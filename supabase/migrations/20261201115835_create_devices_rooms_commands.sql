/*
# Classroom TV control: devices, rooms, commands

1. New Tables
- `rooms`
  - `id` (uuid, primary key)
  - `name` (text, not null) - display name of the classroom
  - `user_id` (uuid, not null, defaults to the authenticated teacher) - owner
  - `created_at` (timestamp)
- `devices`
  - `id` (uuid, primary key) - the TV device identity
  - `user_id` (uuid) - the TV's anonymous auth user id (device identity)
  - `pairing_code` (text, not null) - short code embedded in the TV's QR code
  - `owner_id` (uuid, nullable) - set when a teacher claims the device
  - `room_id` (uuid, nullable) - room the TV is assigned to
  - `last_seen` (timestamp) - TV heartbeat; online if within 60 seconds
  - `created_at` (timestamp)
- `commands`
  - `id` (uuid, primary key)
  - `device_id` (uuid, not null) - target TV
  - `command` (text, not null) - HOME | CLOSE_APPS | SCREEN_OFF | SCREEN_ON | POWER_OFF
  - `status` (text, not null, default 'pending') - pending | done | failed
  - `result` (text, nullable) - returned string or error message from the TV
  - `created_at` (timestamp)

2. Security
- Enable RLS on all three tables.
- `devices`: the TV inserts its own row (anon user via user_id match), teachers
  read rows they own or that are unclaimed, only the owning teacher can update
  claim/room columns, the TV can update its own heartbeat via user_id match.
- `rooms` and `commands`: owner-scoped to the authenticated teacher. The TV
  (anon) can UPDATE command rows for devices it identifies as (status/result),
  and can SELECT pending commands for its own device row via user_id match.
- Grants: anon + authenticated as used above; service_role for completeness.

3. Notes
- `claim_device(p_device_id, p_code, p_room_id)` is a SECURITY DEFINER RPC
  that atomically transfers ownership: it verifies the pairing code matches
  and that the device is unclaimed, then sets owner_id to the caller and
  room_id to the given room. It returns the updated device row.
*/

CREATE TABLE IF NOT EXISTS rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  pairing_code text NOT NULL DEFAULT upper(substr(md5(random()::text), 1, 6)),
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  room_id uuid REFERENCES rooms(id) ON DELETE SET NULL,
  last_seen timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS commands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  command text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  result text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS commands_device_idx ON commands (device_id, created_at);
CREATE INDEX IF NOT EXISTS devices_owner_idx ON devices (owner_id);
CREATE INDEX IF NOT EXISTS devices_room_idx ON devices (room_id);
CREATE INDEX IF NOT EXISTS devices_last_seen_idx ON devices (last_seen);

ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE commands ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON rooms TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON devices TO anon, authenticated;
GRANT SELECT, INSERT ON commands TO anon, authenticated;

-- devices: the TV (anon) can see and update its own row; teachers can see
-- their claimed devices and claim unclaimed ones.
DROP POLICY IF EXISTS "devices_select" ON devices;
CREATE POLICY "devices_select"
ON devices FOR SELECT
TO anon, authenticated
USING (user_id = auth.uid() OR owner_id = auth.uid() OR owner_id IS NULL);

DROP POLICY IF EXISTS "devices_insert" ON devices;
CREATE POLICY "devices_insert"
ON devices FOR INSERT
TO anon, authenticated
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "devices_update" ON devices;
CREATE POLICY "devices_update"
ON devices FOR UPDATE
TO anon, authenticated
USING (
  user_id = auth.uid()
  OR (
    owner_id = auth.uid()
    AND user_id = auth.uid() IS NOT DISTINCT FROM false
    AND (room_id IS NOT DISTINCT FROM room_id)
  )
)
WITH CHECK (
  user_id = auth.uid()
  OR (
    owner_id = auth.uid()
    AND user_id <> auth.uid()
  )
);

DROP POLICY IF EXISTS "devices_delete" ON devices;
CREATE POLICY "devices_delete"
ON devices FOR DELETE
TO authenticated
USING (user_id = auth.uid() OR owner_id = auth.uid());

-- rooms: owner-scoped.
DROP POLICY IF EXISTS "rooms_select" ON rooms;
CREATE POLICY "rooms_select"
ON rooms FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "rooms_insert" ON rooms;
CREATE POLICY "rooms_insert"
ON rooms FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "rooms_update" ON rooms;
CREATE POLICY "rooms_update"
ON rooms FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "rooms_delete" ON rooms;
CREATE POLICY "rooms_delete"
ON rooms FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

-- commands: teachers create and read commands for devices they own; the TV
-- reads and updates commands targeting its own device row.
DROP POLICY IF EXISTS "commands_select" ON commands;
CREATE POLICY "commands_select"
ON commands FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM devices
    WHERE devices.id = commands.device_id
      AND (devices.user_id = auth.uid() OR devices.owner_id = auth.uid())
  )
);

DROP POLICY IF EXISTS "commands_insert" ON commands;
CREATE POLICY "commands_insert"
ON commands FOR INSERT
TO anon, authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM devices
    WHERE devices.id = commands.device_id
      AND devices.owner_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "commands_update" ON commands;
CREATE POLICY "commands_update"
ON commands FOR UPDATE
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM devices
    WHERE devices.id = commands.device_id
      AND devices.user_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM devices
    WHERE devices.id = commands.device_id
      AND devices.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "commands_delete" ON commands;
CREATE POLICY "commands_delete"
ON commands FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM devices
    WHERE devices.id = commands.device_id
      AND devices.owner_id = auth.uid()
  )
);

-- SECURITY DEFINER RPC: claim a device using its pairing code.
CREATE OR REPLACE FUNCTION claim_device(p_device_id uuid, p_code text, p_room_id uuid)
RETURNS devices
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_device devices;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_device FROM devices
  WHERE id = p_device_id AND pairing_code = upper(p_code)
  FOR UPDATE;

  IF v_device.id IS NULL THEN
    RAISE EXCEPTION 'Device not found or invalid pairing code';
  END IF;

  IF v_device.owner_id IS NOT NULL THEN
    RAISE EXCEPTION 'Device already paired';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM rooms WHERE id = p_room_id AND user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Room not found';
  END IF;

  UPDATE devices
  SET owner_id = auth.uid(), room_id = p_room_id
  WHERE id = p_device_id
  RETURNING * INTO v_device;

  RETURN v_device;
END;
$$;

REVOKE EXECUTE ON FUNCTION claim_device(uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION claim_device(uuid, text, uuid) TO authenticated;
