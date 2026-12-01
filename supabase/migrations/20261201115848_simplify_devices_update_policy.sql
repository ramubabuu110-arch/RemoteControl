/*
# Simplify devices UPDATE policy

1. Modified Tables
- `devices`: the UPDATE policy now only lets a device update the row matching
  its own auth user id (used for heartbeat / last_seen). Teacher-side changes
  (claiming, room assignment) go exclusively through the claim_device RPC.

2. Security
- Replaces the convoluted previous policy with a single clear predicate.
*/

DROP POLICY IF EXISTS "devices_update" ON devices;
CREATE POLICY "devices_update"
ON devices FOR UPDATE
TO anon, authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());
