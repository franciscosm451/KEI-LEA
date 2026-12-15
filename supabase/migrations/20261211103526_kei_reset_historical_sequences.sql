create or replace function public.kei_reset_sequences()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_catalog.setval(
    pg_catalog.pg_get_serial_sequence('public.rewards', 'id')::regclass,
    coalesce((select max(id) from public.rewards), 0) + 1,
    false
  );
  perform pg_catalog.setval(
    pg_catalog.pg_get_serial_sequence('public.stamp_events', 'id')::regclass,
    coalesce((select max(id) from public.stamp_events), 0) + 1,
    false
  );
  perform pg_catalog.setval(
    pg_catalog.pg_get_serial_sequence('public.files', 'id')::regclass,
    coalesce((select max(id) from public.files), 0) + 1,
    false
  );
end;
$$;

revoke all on function public.kei_reset_sequences() from public, anon, authenticated;
grant execute on function public.kei_reset_sequences() to service_role;
