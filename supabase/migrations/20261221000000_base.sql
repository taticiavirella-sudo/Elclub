-- Base de datos de Él club.
-- Las reglas importantes (quién puede cargar partidos, quién puede votar, anonimato)
-- viven acá adentro, en la base, para que nadie pueda saltearlas desde la app.


-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 40),
  created_at timestamptz not null default now()
);

create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 40),
  invite_code text not null unique,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.club_members (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (club_id, user_id)
);

-- Plantel: los jugadores del club. Un jugador puede existir sin cuenta
-- (lo carga el admin) y después un miembro lo "reclama" como propio.
create table public.players (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 30),
  user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (club_id, user_id)
);
create unique index players_unique_name on public.players (club_id, lower(trim(name)));

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  played_on date not null,
  kickoff time,
  venue text check (venue is null or length(venue) <= 60),
  format smallint not null default 5 check (format in (5, 7, 8)),
  team_a_name text not null default 'Equipo A' check (length(trim(team_a_name)) between 1 and 24),
  team_b_name text not null default 'Equipo B' check (length(trim(team_b_name)) between 1 and 24),
  score_a smallint check (score_a >= 0),
  score_b smallint check (score_b >= 0),
  -- Obligatorio: el admin fija cuándo cierra la votación.
  votes_close_at timestamptz not null,
  -- MVP elegido a mano en el prototipo (solo para partidos importados).
  legacy_mvp_player_id uuid references public.players (id) on delete set null,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  check ((score_a is null) = (score_b is null))
);
create index matches_club_date on public.matches (club_id, played_on desc);

create table public.match_players (
  match_id uuid not null references public.matches (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  team char(1) not null check (team in ('A', 'B')),
  goals smallint not null default 0 check (goals >= 0),
  assists smallint not null default 0 check (assists >= 0),
  primary key (match_id, player_id)
);

-- Votos. Nadie los lee directo: se votan y se cuentan con funciones de abajo,
-- así ningún jugador puede ver qué votó otro.
create table public.ballots (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  voter_player_id uuid not null references public.players (id) on delete cascade,
  mvp_player_id uuid not null references public.players (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (match_id, voter_player_id),
  check (voter_player_id <> mvp_player_id)
);

create table public.ballot_ratings (
  ballot_id uuid not null references public.ballots (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  rating smallint not null check (rating between 1 and 10),
  primary key (ballot_id, player_id)
);

-- Confirmación de asistencia al próximo partido.
create table public.attendance (
  match_id uuid not null references public.matches (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  status text not null check (status in ('yes', 'no', 'maybe')),
  updated_at timestamptz not null default now(),
  primary key (match_id, player_id)
);

-- ---------------------------------------------------------------------------
-- Ayudantes de permisos
-- ---------------------------------------------------------------------------

create function public.is_member(p_club uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from club_members where club_id = p_club and user_id = auth.uid());
$$;

create function public.is_admin(p_club uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from club_members where club_id = p_club and user_id = auth.uid() and role = 'admin');
$$;

create function public.match_club(p_match uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select club_id from matches where id = p_match;
$$;

-- ---------------------------------------------------------------------------
-- Seguridad por fila (RLS)
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.clubs enable row level security;
alter table public.club_members enable row level security;
alter table public.players enable row level security;
alter table public.matches enable row level security;
alter table public.match_players enable row level security;
alter table public.ballots enable row level security;
alter table public.ballot_ratings enable row level security;
alter table public.attendance enable row level security;

-- Perfiles: cada uno edita el suyo; se ven los de gente con la que compartís club.
create policy profiles_select on public.profiles for select using (
  id = auth.uid() or exists (
    select 1 from club_members a join club_members b on a.club_id = b.club_id
    where a.user_id = auth.uid() and b.user_id = profiles.id)
);
create policy profiles_insert on public.profiles for insert with check (id = auth.uid());
create policy profiles_update on public.profiles for update using (id = auth.uid());

-- Clubes: se ven si sos miembro. Se crean y se unen con funciones.
create policy clubs_select on public.clubs for select using (is_member(id));
create policy clubs_update on public.clubs for update using (is_admin(id));

create policy members_select on public.club_members for select using (is_member(club_id));
create policy members_update on public.club_members for update using (is_admin(club_id));
create policy members_delete on public.club_members for delete using (is_admin(club_id) or user_id = auth.uid());

create policy players_select on public.players for select using (is_member(club_id));
create policy players_insert on public.players for insert with check (is_admin(club_id));
create policy players_update on public.players for update using (is_admin(club_id));
create policy players_delete on public.players for delete using (is_admin(club_id));

create policy matches_select on public.matches for select using (is_member(club_id));
create policy matches_insert on public.matches for insert with check (is_admin(club_id));
create policy matches_update on public.matches for update using (is_admin(club_id));
create policy matches_delete on public.matches for delete using (is_admin(club_id));

create policy mp_select on public.match_players for select using (is_member(match_club(match_id)));
create policy mp_insert on public.match_players for insert with check (is_admin(match_club(match_id)));
create policy mp_update on public.match_players for update using (is_admin(match_club(match_id)));
create policy mp_delete on public.match_players for delete using (is_admin(match_club(match_id)));

-- ballots y ballot_ratings: sin políticas = nadie los lee ni escribe directo.

create policy att_select on public.attendance for select using (is_member(match_club(match_id)));
create policy att_write on public.attendance for insert with check (
  exists (select 1 from players p where p.id = player_id and p.user_id = auth.uid()
          and p.club_id = match_club(match_id)));
create policy att_update on public.attendance for update using (
  exists (select 1 from players p where p.id = player_id and p.user_id = auth.uid()));
create policy att_delete on public.attendance for delete using (
  exists (select 1 from players p where p.id = player_id and p.user_id = auth.uid()));

-- ---------------------------------------------------------------------------
-- Funciones (lo que la app llama)
-- ---------------------------------------------------------------------------

-- Código de invitación de 6 caracteres, sin letras que se confunden (0/O, 1/I).
create function public.new_invite_code() returns text
language plpgsql volatile set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from clubs where invite_code = code);
  end loop;
  return code;
end $$;

-- Crea un club: quien lo crea queda como admin y como primer jugador del plantel.
create function public.create_club(p_name text, p_player_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare club uuid;
begin
  if auth.uid() is null then raise exception 'Tenés que iniciar sesión.'; end if;
  insert into clubs (name, invite_code, created_by) values (trim(p_name), new_invite_code(), auth.uid())
    returning id into club;
  insert into club_members (club_id, user_id, role) values (club, auth.uid(), 'admin');
  insert into players (club_id, name, user_id) values (club, trim(p_player_name), auth.uid());
  return club;
end $$;

-- Unirse a un club con el código. Devuelve el id del club.
create function public.join_club(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare club uuid;
begin
  if auth.uid() is null then raise exception 'Tenés que iniciar sesión.'; end if;
  select id into club from clubs where invite_code = upper(trim(p_code));
  if club is null then raise exception 'No existe un club con ese código.'; end if;
  insert into club_members (club_id, user_id) values (club, auth.uid()) on conflict do nothing;
  return club;
end $$;

-- "Este soy yo": vincula tu cuenta con un jugador del plantel que todavía no tiene dueño,
-- o crea uno nuevo con tu nombre si pasás p_player = null.
create function public.claim_player(p_club uuid, p_player uuid, p_new_name text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if not is_member(p_club) then raise exception 'No sos miembro de este club.'; end if;
  if exists (select 1 from players where club_id = p_club and user_id = auth.uid()) then
    raise exception 'Ya tenés un jugador en este club.';
  end if;
  if p_player is null then
    insert into players (club_id, name, user_id) values (p_club, trim(p_new_name), auth.uid()) returning id into pid;
  else
    update players set user_id = auth.uid()
      where id = p_player and club_id = p_club and user_id is null returning id into pid;
    if pid is null then raise exception 'Ese jugador ya tiene dueño.'; end if;
  end if;
  return pid;
end $$;

-- Votar. Valida todas las reglas acá adentro:
-- solo votan los que jugaron, una vez, antes del cierre, sin votarse a sí mismos,
-- y con nota de 1 a 10 para cada uno de los demás.
-- p_ratings: {"<player_id>": 7, ...}
create function public.cast_vote(p_match uuid, p_mvp uuid, p_ratings jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  m matches;
  voter uuid;
  others uuid[];
  ballot uuid;
  k text;
  r int;
begin
  select * into m from matches where id = p_match;
  if m is null then raise exception 'El partido no existe.'; end if;
  if m.score_a is null then raise exception 'El partido todavía no tiene resultado.'; end if;
  if now() >= m.votes_close_at then raise exception 'La votación ya cerró.'; end if;

  select p.id into voter from players p join match_players mp on mp.player_id = p.id
    where mp.match_id = p_match and p.user_id = auth.uid();
  if voter is null then raise exception 'Solo votan los que jugaron el partido.'; end if;
  if exists (select 1 from ballots where match_id = p_match and voter_player_id = voter) then
    raise exception 'Ya votaste en este partido.';
  end if;
  if p_mvp = voter then raise exception 'No te podés votar como MVP.'; end if;
  if not exists (select 1 from match_players where match_id = p_match and player_id = p_mvp) then
    raise exception 'El MVP tiene que ser alguien que jugó.';
  end if;

  select array_agg(player_id) into others from match_players where match_id = p_match and player_id <> voter;
  if p_ratings ? voter::text then raise exception 'No te podés poner nota.'; end if;
  for k in select jsonb_object_keys(p_ratings) loop
    if not (k::uuid = any (others)) then raise exception 'Hay notas para alguien que no jugó.'; end if;
  end loop;
  if (select count(*) from jsonb_object_keys(p_ratings)) <> coalesce(array_length(others, 1), 0) then
    raise exception 'Falta ponerle nota a todos los que jugaron.';
  end if;

  insert into ballots (match_id, voter_player_id, mvp_player_id) values (p_match, voter, p_mvp)
    returning id into ballot;
  for k in select jsonb_object_keys(p_ratings) loop
    begin
      r := (p_ratings ->> k)::int;
    exception when others then
      raise exception 'Las notas van de 1 a 10.';
    end;
    if r is null or r < 1 or r > 10 or (p_ratings ->> k)::numeric <> r then
      raise exception 'Las notas van de 1 a 10.';
    end if;
    insert into ballot_ratings (ballot_id, player_id, rating) values (ballot, k::uuid, r);
  end loop;
end $$;

-- Estado de la votación de un partido. Nunca dice quién votó qué.
-- status: 'open' (abierta), 'no_quorum' (cerró sin llegar al 75%), 'done' (hay resultados).
-- i_voted: si el usuario actual ya votó.
create function public.vote_status(p_match uuid)
returns table (status text, votes int, needed int, i_voted boolean)
language plpgsql stable security definer set search_path = public as $$
declare m matches; n_players int; n_votes int; mine boolean;
begin
  select * into m from matches where id = p_match;
  if m is null or not is_member(m.club_id) then raise exception 'No tenés acceso a este partido.'; end if;
  select count(*) into n_players from match_players where match_id = p_match;
  select count(*) into n_votes from ballots where match_id = p_match;
  select exists (select 1 from ballots b join players p on p.id = b.voter_player_id
                 where b.match_id = p_match and p.user_id = auth.uid()) into mine;
  needed := ceil(n_players * 0.75);
  votes := n_votes;
  i_voted := mine;
  if now() < m.votes_close_at then status := 'open';
  elsif n_votes < needed then status := 'no_quorum';
  else status := 'done';
  end if;
  return next;
end $$;

-- Resultados por jugador de un partido ya cerrado con quórum:
-- nota promedio, votos de MVP y si salió MVP (empate: mejor promedio; si sigue, compartido).
create function public.match_results(p_match uuid)
returns table (player_id uuid, avg_rating numeric, mvp_votes int, is_mvp boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare s record;
begin
  select * into s from vote_status(p_match);
  if s.status <> 'done' then return; end if;
  return query
  with avgs as (
    select br.player_id, avg(br.rating)::numeric as a
    from ballot_ratings br join ballots b on b.id = br.ballot_id
    where b.match_id = p_match group by br.player_id
  ), mv as (
    select mvp_player_id as player_id, count(*)::int as v from ballots where match_id = p_match group by 1
  ), base as (
    select mp.player_id, round(coalesce(avgs.a, 0), 2) as a, coalesce(mv.v, 0) as v
    from match_players mp left join avgs using (player_id) left join mv using (player_id)
    where mp.match_id = p_match
  ), top_votes as (
    select player_id, a from base where v = (select max(v) from base) and v > 0
  )
  select b.player_id, b.a, b.v,
         b.player_id in (select t.player_id from top_votes t where t.a = (select max(a) from top_votes))
  from base b;
end $$;

-- MVP de todos los partidos cerrados de un club (para la tabla anual).
create function public.club_mvps(p_club uuid)
returns table (match_id uuid, player_id uuid)
language plpgsql stable security definer set search_path = public as $$
declare mm record;
begin
  if not is_member(p_club) then raise exception 'No sos miembro de este club.'; end if;
  for mm in select id, legacy_mvp_player_id from matches
            where club_id = p_club and score_a is not null loop
    if mm.legacy_mvp_player_id is not null then
      match_id := mm.id; player_id := mm.legacy_mvp_player_id; return next;
    else
      return query select mm.id, r.player_id from match_results(mm.id) r where r.is_mvp;
    end if;
  end loop;
end $$;

-- Las funciones solo para usuarios con sesión.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
