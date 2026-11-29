-- The server-only functions (create_room, load_room, commit_move) run as their caller,
-- service_role, so it needs table access. Local stacks grant this through default privileges,
-- but newer hosted projects don't, so grant it explicitly. Players (anon / authenticated) still
-- get nothing: see 20261128120000_rooms.sql.
grant select, insert, update, delete on table public.rooms, public.room_secrets to service_role;
