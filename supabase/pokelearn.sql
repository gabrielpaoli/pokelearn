create table public.pokelearn_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 0,
  epoch uuid not null default gen_random_uuid(),
  completed jsonb not null default '[]'::jsonb check (jsonb_typeof(completed) = 'array')
);

alter table public.pokelearn_progress enable row level security;
revoke all on public.pokelearn_progress from anon, authenticated;

create function public.pokelearn_read_progress(expected_user_id uuid)
returns table(revision bigint, epoch uuid, completed jsonb)
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or auth.uid() is distinct from expected_user_id then raise exception 'Authentication required'; end if;
  insert into public.pokelearn_progress (user_id) values (auth.uid())
  on conflict (user_id) do nothing;
  return query select p.revision, p.epoch, p.completed
    from public.pokelearn_progress p where p.user_id = auth.uid();
end;
$$;

create function public.pokelearn_write_progress(
  expected_user_id uuid, expected_revision bigint, new_completed jsonb, is_reset boolean
)
returns table(revision bigint, epoch uuid, completed jsonb)
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or auth.uid() is distinct from expected_user_id then raise exception 'Authentication required'; end if;
  if jsonb_typeof(new_completed) is distinct from 'array' or is_reset is null then
    raise exception 'Invalid progress';
  end if;
  return query update public.pokelearn_progress p
    set revision = p.revision + 1,
        epoch = case when is_reset then gen_random_uuid() else p.epoch end,
        completed = new_completed
    where p.user_id = auth.uid() and p.revision = expected_revision
    returning p.revision, p.epoch, p.completed;
end;
$$;

revoke all on function public.pokelearn_read_progress(uuid) from public, anon;
revoke all on function public.pokelearn_write_progress(uuid, bigint, jsonb, boolean) from public, anon;
grant execute on function public.pokelearn_read_progress(uuid) to authenticated;
grant execute on function public.pokelearn_write_progress(uuid, bigint, jsonb, boolean) to authenticated;
