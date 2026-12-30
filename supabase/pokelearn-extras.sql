-- Ejecutar una sola vez, después de pokelearn.sql.
-- Las funciones anteriores se conservan para las versiones ya publicadas de la app.
alter table public.pokelearn_progress
  add column extras jsonb not null default '{}'::jsonb
  check (jsonb_typeof(extras) = 'object' and pg_column_size(extras) < 16384);

create function public.pokelearn_read_state(expected_user_id uuid)
returns table(revision bigint, epoch uuid, completed jsonb, extras jsonb)
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or auth.uid() is distinct from expected_user_id then raise exception 'Authentication required'; end if;
  insert into public.pokelearn_progress (user_id) values (auth.uid())
  on conflict (user_id) do nothing;
  return query select p.revision, p.epoch, p.completed, p.extras
    from public.pokelearn_progress p where p.user_id = auth.uid();
end;
$$;

create function public.pokelearn_write_state(
  expected_user_id uuid, expected_revision bigint, new_completed jsonb, new_extras jsonb, is_reset boolean
)
returns table(revision bigint, epoch uuid, completed jsonb, extras jsonb)
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or auth.uid() is distinct from expected_user_id then raise exception 'Authentication required'; end if;
  if jsonb_typeof(new_completed) is distinct from 'array'
    or jsonb_typeof(new_extras) is distinct from 'object' or is_reset is null then
    raise exception 'Invalid progress';
  end if;
  return query update public.pokelearn_progress p
    set revision = p.revision + 1,
        epoch = case when is_reset then gen_random_uuid() else p.epoch end,
        completed = new_completed,
        extras = new_extras
    where p.user_id = auth.uid() and p.revision = expected_revision
    returning p.revision, p.epoch, p.completed, p.extras;
end;
$$;

revoke all on function public.pokelearn_read_state(uuid) from public, anon;
revoke all on function public.pokelearn_write_state(uuid, bigint, jsonb, jsonb, boolean) from public, anon;
grant execute on function public.pokelearn_read_state(uuid) to authenticated;
grant execute on function public.pokelearn_write_state(uuid, bigint, jsonb, jsonb, boolean) to authenticated;
