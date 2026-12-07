-- Modo Bingo: salas, jugadores, respuestas.
-- Lectura pública solo de salas y jugadores (tableros visibles para la TV).
-- Toda escritura pasa por funciones que validan un token secreto
-- (anfitrión o jugador). Los datos de la canción solo se publican al revelar.

create table public.bingo_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  side text not null check (side in ('A', 'B')),
  status text not null default 'lobby' check (status in ('lobby', 'jugando', 'terminada')),
  round_no int not null default 0,
  round jsonb,
  winner_id uuid,
  winning_line int[],
  created_at timestamptz not null default now()
);
create index bingo_rooms_code_idx on public.bingo_rooms (code, created_at desc);

create table public.bingo_room_secrets (
  room_id uuid primary key references public.bingo_rooms on delete cascade,
  host_token text not null
);

create table public.bingo_players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.bingo_rooms on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  board jsonb not null,
  answered_round int not null default 0,
  can_mark_round int not null default 0,
  last_result jsonb,
  joined_at timestamptz not null default now(),
  unique (room_id, name)
);
create index bingo_players_room_idx on public.bingo_players (room_id);

create table public.bingo_player_secrets (
  player_id uuid primary key references public.bingo_players on delete cascade,
  token text not null
);

create table public.bingo_answers (
  room_id uuid not null references public.bingo_rooms on delete cascade,
  round_no int not null,
  player_id uuid not null references public.bingo_players on delete cascade,
  value text not null check (char_length(value) <= 100),
  created_at timestamptz not null default now(),
  primary key (player_id, round_no)
);
create index bingo_answers_room_idx on public.bingo_answers (room_id, round_no);

alter table public.bingo_rooms enable row level security;
alter table public.bingo_room_secrets enable row level security;
alter table public.bingo_players enable row level security;
alter table public.bingo_player_secrets enable row level security;
alter table public.bingo_answers enable row level security;

create policy "salas visibles" on public.bingo_rooms for select to anon, authenticated using (true);
create policy "jugadores visibles" on public.bingo_players for select to anon, authenticated using (true);

alter publication supabase_realtime add table public.bingo_rooms, public.bingo_players;

-- ---------- Helpers internos ----------

create function public.bingo_check_host(p_room uuid, p_token text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from bingo_room_secrets where room_id = p_room and host_token = p_token) then
    raise exception 'No autorizado';
  end if;
end $$;

create function public.bingo_check_player(p_player uuid, p_token text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from bingo_player_secrets where player_id = p_player and token = p_token) then
    raise exception 'No autorizado';
  end if;
end $$;

-- ---------- Anfitrión ----------

create function public.bingo_create_room(p_side text) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_alpha text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_id uuid;
  v_token text := gen_random_uuid()::text;
begin
  if p_side not in ('A', 'B') then raise exception 'Lado inválido'; end if;
  loop
    select string_agg(substr(v_alpha, 1 + floor(random() * length(v_alpha))::int, 1), '')
      into v_code from generate_series(1, 4);
    exit when not exists (
      select 1 from bingo_rooms where code = v_code and created_at > now() - interval '2 days'
    );
  end loop;
  insert into bingo_rooms (code, side) values (v_code, p_side) returning id into v_id;
  insert into bingo_room_secrets (room_id, host_token) values (v_id, v_token);
  return json_build_object('room_id', v_id, 'code', v_code, 'host_token', v_token);
end $$;

create function public.bingo_host_update(p_room uuid, p_token text, p_patch jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform bingo_check_host(p_room, p_token);
  update bingo_rooms set
    status = coalesce(p_patch ->> 'status', status),
    round_no = coalesce((p_patch ->> 'round_no')::int, round_no),
    round = case when p_patch ? 'round' then p_patch -> 'round' else round end
  where id = p_room;
end $$;

create function public.bingo_host_answers(p_room uuid, p_token text, p_round_no int)
returns table (player_id uuid, value text)
language plpgsql security definer set search_path = public as $$
begin
  perform bingo_check_host(p_room, p_token);
  return query select a.player_id, a.value from bingo_answers a
    where a.room_id = p_room and a.round_no = p_round_no;
end $$;

create function public.bingo_host_results(p_room uuid, p_token text, p_round_no int, p_correct uuid[])
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform bingo_check_host(p_room, p_token);
  update bingo_players set
    last_result = jsonb_build_object('round', p_round_no, 'correct', id = any (p_correct)),
    can_mark_round = case when id = any (p_correct) then p_round_no else 0 end
  where room_id = p_room;
end $$;

-- ---------- Jugador ----------

create function public.bingo_join(p_code text, p_name text) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_room bingo_rooms;
  v_board jsonb;
  v_id uuid;
  v_token text := gen_random_uuid()::text;
begin
  select * into v_room from bingo_rooms
    where code = upper(trim(p_code)) and status <> 'terminada'
    order by created_at desc limit 1;
  if v_room.id is null then raise exception 'Sala no encontrada'; end if;
  if (select count(*) from bingo_players where room_id = v_room.id) >= 12 then
    raise exception 'La sala está llena';
  end if;

  -- 25 casillas: 5 de cada color, en orden aleatorio.
  select jsonb_agg(jsonb_build_object('c', c, 'm', false) order by random()) into v_board
    from unnest(array['verde', 'morado', 'azul', 'rosa', 'amarillo']) c
    cross join generate_series(1, 5);

  begin
    insert into bingo_players (room_id, name, board) values (v_room.id, trim(p_name), v_board)
      returning id into v_id;
  exception when unique_violation then
    raise exception 'Ese nombre ya está en uso en esta sala';
  end;
  insert into bingo_player_secrets (player_id, token) values (v_id, v_token);
  return json_build_object('player_id', v_id, 'room_id', v_room.id, 'token', v_token);
end $$;

create function public.bingo_submit_answer(p_player uuid, p_token text, p_value text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_room bingo_rooms;
begin
  perform bingo_check_player(p_player, p_token);
  select r.* into v_room from bingo_rooms r join bingo_players p on p.room_id = r.id where p.id = p_player;
  if v_room.status <> 'jugando' or v_room.round ->> 'phase' <> 'respondiendo' then
    raise exception 'La ronda no está recibiendo respuestas';
  end if;
  insert into bingo_answers (room_id, round_no, player_id, value)
    values (v_room.id, v_room.round_no, p_player, left(p_value, 100))
    on conflict (player_id, round_no) do update set value = excluded.value, created_at = now();
  update bingo_players set answered_round = v_room.round_no where id = p_player;
end $$;

create function public.bingo_mark(p_player uuid, p_token text, p_cell int) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_player bingo_players;
  v_room bingo_rooms;
  v_board jsonb;
  v_lines int[] := array[
    [0,1,2,3,4],[5,6,7,8,9],[10,11,12,13,14],[15,16,17,18,19],[20,21,22,23,24],
    [0,5,10,15,20],[1,6,11,16,21],[2,7,12,17,22],[3,8,13,18,23],[4,9,14,19,24],
    [0,6,12,18,24],[4,8,12,16,20]
  ];
  v_line int[];
  v_done boolean;
begin
  perform bingo_check_player(p_player, p_token);
  select * into v_player from bingo_players where id = p_player for update;
  select * into v_room from bingo_rooms where id = v_player.room_id for update;
  if v_room.status <> 'jugando' then raise exception 'La partida no está en curso'; end if;
  if v_player.can_mark_round <> v_room.round_no then raise exception 'No tienes casilla para marcar'; end if;
  if p_cell < 0 or p_cell > 24 then raise exception 'Casilla inválida'; end if;
  if v_player.board -> p_cell ->> 'c' <> v_room.round ->> 'color'
     or (v_player.board -> p_cell ->> 'm')::boolean then
    raise exception 'Esa casilla no se puede marcar';
  end if;

  v_board := jsonb_set(v_player.board, array[p_cell::text, 'm'], 'true');
  update bingo_players set board = v_board, can_mark_round = 0 where id = p_player;

  foreach v_line slice 1 in array v_lines loop
    select bool_and((v_board -> i ->> 'm')::boolean) into v_done from unnest(v_line) i;
    if v_done then
      if v_room.winner_id is null then
        update bingo_rooms set winner_id = p_player, winning_line = v_line, status = 'terminada'
          where id = v_room.id;
      end if;
      return json_build_object('won', true);
    end if;
  end loop;
  return json_build_object('won', false);
end $$;

-- Permisos: solo las funciones públicas son ejecutables por clientes.
revoke all on function public.bingo_check_host(uuid, text) from public, anon, authenticated;
revoke all on function public.bingo_check_player(uuid, text) from public, anon, authenticated;
grant execute on function
  public.bingo_create_room(text),
  public.bingo_host_update(uuid, text, jsonb),
  public.bingo_host_answers(uuid, text, int),
  public.bingo_host_results(uuid, text, int, uuid[]),
  public.bingo_join(text, text),
  public.bingo_submit_answer(uuid, text, text),
  public.bingo_mark(uuid, text, int)
to anon, authenticated;
