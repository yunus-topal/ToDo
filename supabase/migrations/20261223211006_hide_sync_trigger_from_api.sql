-- Supabase grants new functions to its API roles by default. This one is only for the triggers.
revoke execute on function public.stamp_sync_row() from anon, authenticated;
