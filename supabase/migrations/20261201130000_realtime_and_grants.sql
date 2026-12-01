GRANT UPDATE, DELETE ON commands TO anon, authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.commands;
ALTER PUBLICATION supabase_realtime ADD TABLE public.devices;
