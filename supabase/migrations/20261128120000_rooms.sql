-- Online rooms. There is no sign-in: anyone who knows a room's id can play any seat.
--
-- Players (anon / authenticated roles) get NO direct access to either table: RLS is on with no
-- policies, and table privileges are revoked as well. They read a room only through get_room(),
-- which returns public fields for one id (so rooms can't be listed). Every write goes through
-- the submit-move / create-room Edge Functions, which call the service-role-only functions below.

create table public.rooms (
  id           text primary key check (id ~ '^[A-Za-z0-9_-]{22}$'),
  player_count smallint not null check (player_count between 2 and 4),
  names        jsonb not null,
  -- Goes up by one with every accepted move or rename; a write must name the version it read.
  version      integer not null default 0,
  public_state jsonb not null,
  -- Events from the move that produced this version, so clients can animate it.
  last_events  jsonb not null default '[]'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- SECRET: the full game state (face-down tile order, RNG) and the seed. Never sent to players.
create table public.room_secrets (
  room_id text primary key references public.rooms (id) on delete cascade,
  seed    text not null,
  state   jsonb not null
);

alter table public.rooms enable row level security;
alter table public.room_secrets enable row level security;
revoke all on table public.rooms, public.room_secrets from anon, authenticated;

-- Public read of one room.
create function public.get_room(p_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'version', r.version, 'names', r.names,
    'state', r.public_state, 'events', r.last_events)
  from public.rooms r
  where r.id = p_id
$$;

-- Server only: create a room with its secret state.
create function public.create_room(
  p_id text, p_player_count smallint, p_names jsonb, p_public_state jsonb, p_seed text, p_state jsonb)
returns void
language sql
set search_path = ''
as $$
  insert into public.rooms (id, player_count, names, public_state)
  values (p_id, p_player_count, p_names, p_public_state);
  insert into public.room_secrets (room_id, seed, state) values (p_id, p_seed, p_state);
$$;

-- Server only: a room with its full state, for applying a move.
create function public.load_room(p_id text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('id', r.id, 'version', r.version, 'names', r.names, 'state', s.state)
  from public.rooms r
  join public.room_secrets s on s.room_id = r.id
  where r.id = p_id
$$;

-- Server only: save the next version, but only if nobody else saved since p_expected_version.
create function public.commit_move(
  p_id text, p_expected_version integer, p_names jsonb, p_public_state jsonb, p_events jsonb, p_state jsonb)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  update public.rooms
     set version = version + 1, names = p_names, public_state = p_public_state,
         last_events = p_events, updated_at = now()
   where id = p_id and version = p_expected_version;
  if not found then
    return false;
  end if;
  update public.room_secrets set state = p_state where room_id = p_id;
  return true;
end
$$;

-- Functions are executable by everyone by default (and Supabase also grants anon/authenticated
-- explicitly): lock each one down to who should call it.
revoke execute on function public.get_room(text) from public, anon, authenticated;
revoke execute on function public.create_room(text, smallint, jsonb, jsonb, text, jsonb) from public, anon, authenticated;
revoke execute on function public.load_room(text) from public, anon, authenticated;
revoke execute on function public.commit_move(text, integer, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;

grant execute on function public.get_room(text) to anon, authenticated, service_role;
grant execute on function public.create_room(text, smallint, jsonb, jsonb, text, jsonb) to service_role;
grant execute on function public.load_room(text) to service_role;
grant execute on function public.commit_move(text, integer, jsonb, jsonb, jsonb, jsonb) to service_role;
