-- Bingo v2: varias casillas por ronda (duración exacta = 2), cambiar la casilla
-- marcada antes del siguiente giro y varios ganadores simultáneos.

alter table public.bingo_players
  add column marks_left int not null default 0,
  add column round_marks int[] not null default '{}';

alter table public.bingo_rooms add column winners jsonb;

drop function public.bingo_host_results(uuid, text, int, uuid[]);

-- p_marks: {"<player_id>": n} casillas que gana cada jugador (0 = no acertó).
create function public.bingo_host_results(p_room uuid, p_token text, p_round_no int, p_marks jsonb)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform bingo_check_host(p_room, p_token);
  update bingo_players set
    last_result = jsonb_build_object(
      'round', p_round_no,
      'correct', coalesce((p_marks ->> id::text)::int, 0) > 0,
      'marks', coalesce((p_marks ->> id::text)::int, 0)),
    can_mark_round = case when coalesce((p_marks ->> id::text)::int, 0) > 0 then p_round_no else 0 end,
    marks_left = coalesce((p_marks ->> id::text)::int, 0),
    round_marks = '{}'
  where room_id = p_room;
end $$;

create or replace function public.bingo_host_update(p_room uuid, p_token text, p_patch jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform bingo_check_host(p_room, p_token);
  update bingo_rooms set
    status = coalesce(p_patch ->> 'status', status),
    round_no = coalesce((p_patch ->> 'round_no')::int, round_no),
    round = case when p_patch ? 'round' then p_patch -> 'round' else round end,
    winners = case when p_patch ? 'winners' then p_patch -> 'winners' else winners end
  where id = p_room;
end $$;

-- Marcar: ya no declara ganador (lo hace el anfitrión cuando todos marcaron).
create or replace function public.bingo_mark(p_player uuid, p_token text, p_cell int) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_player bingo_players;
  v_room bingo_rooms;
begin
  perform bingo_check_player(p_player, p_token);
  select * into v_player from bingo_players where id = p_player for update;
  select * into v_room from bingo_rooms where id = v_player.room_id;
  if v_room.status <> 'jugando' or v_room.round ->> 'phase' <> 'corregida' then
    raise exception 'Ahora no se puede marcar';
  end if;
  if v_player.can_mark_round <> v_room.round_no or v_player.marks_left <= 0 then
    raise exception 'No tienes casillas por marcar';
  end if;
  if p_cell < 0 or p_cell > 24 then raise exception 'Casilla inválida'; end if;
  if v_player.board -> p_cell ->> 'c' <> v_room.round ->> 'color'
     or (v_player.board -> p_cell ->> 'm')::boolean then
    raise exception 'Esa casilla no se puede marcar';
  end if;
  update bingo_players set
    board = jsonb_set(board, array[p_cell::text, 'm'], 'true'),
    marks_left = marks_left - 1,
    round_marks = array_append(round_marks, p_cell)
  where id = p_player;
  return json_build_object('ok', true);
end $$;

-- Desmarcar una casilla marcada en esta ronda (antes del siguiente giro).
create function public.bingo_unmark(p_player uuid, p_token text, p_cell int) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_player bingo_players;
  v_room bingo_rooms;
begin
  perform bingo_check_player(p_player, p_token);
  select * into v_player from bingo_players where id = p_player for update;
  select * into v_room from bingo_rooms where id = v_player.room_id;
  if v_room.status <> 'jugando' or v_room.round ->> 'phase' <> 'corregida'
     or v_player.can_mark_round <> v_room.round_no or not (p_cell = any (v_player.round_marks)) then
    raise exception 'Esa casilla ya no se puede cambiar';
  end if;
  update bingo_players set
    board = jsonb_set(board, array[p_cell::text, 'm'], 'false'),
    marks_left = marks_left + 1,
    round_marks = array_remove(round_marks, p_cell)
  where id = p_player;
end $$;

grant execute on function
  public.bingo_host_results(uuid, text, int, jsonb),
  public.bingo_unmark(uuid, text, int)
to anon, authenticated;
