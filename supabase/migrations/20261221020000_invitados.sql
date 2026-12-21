-- Invitados: cada club tiene tres jugadores fijos "Invitado 1", "Invitado 2" e "Invitado 3".
-- El admin los suma a un partido cuando viene alguien de afuera (máximo 3 por partido,
-- porque cada invitado puede estar una sola vez en el partido).
-- Decidido por Santino (2026-12-21):
-- - Los invitados no votan y no se les pone nota.
-- - No cuentan para el quórum: el 70% se calcula solo sobre los jugadores del club que jugaron.
-- - No entran en la tabla anual (eso lo filtra la app) y no se los puede votar como MVP.
-- Sus goles sí cuentan para el resultado del partido.

alter table public.players add column is_guest boolean not null default false;

-- Los tres invitados de un club.
create function public.add_guests(p_club uuid) returns void
language sql security definer set search_path = public as $$
  insert into players (club_id, name, is_guest)
  select p_club, 'Invitado ' || n, true from generate_series(1, 3) n
  on conflict do nothing;
$$;

-- Clubes nuevos: se crean solos al crear el club.
create function public.clubs_add_guests() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform add_guests(new.id);
  return new;
end $$;
create trigger clubs_add_guests after insert on public.clubs
  for each row execute function public.clubs_add_guests();

-- Clubes que ya existen.
select public.add_guests(id) from public.clubs;

-- Nadie puede crear, renombrar ni borrar un invitado, ni convertir a alguien en invitado.
drop policy players_insert on public.players;
drop policy players_update on public.players;
drop policy players_delete on public.players;
create policy players_insert on public.players for insert with check (is_admin(club_id) and not is_guest);
create policy players_update on public.players for update using (is_admin(club_id) and not is_guest)
  with check (is_admin(club_id) and not is_guest);
create policy players_delete on public.players for delete using (is_admin(club_id) and not is_guest);

-- Regla del quórum en un solo lugar. Para cambiar el porcentaje, se cambia acá
-- (y QUORUM_PERCENT en src/logic/voting.ts).
create function public.quorum_needed(n_players int) returns int
language sql immutable as $$ select ceil(n_players * 70 / 100.0)::int $$;

-- Reclamar jugador: un invitado nunca puede tener dueño.
create or replace function public.claim_player(p_club uuid, p_player uuid, p_new_name text default null) returns uuid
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
    if exists (select 1 from players where id = p_player and is_guest) then
      raise exception 'Los invitados no se pueden reclamar.';
    end if;
    update players set user_id = auth.uid()
      where id = p_player and club_id = p_club and user_id is null returning id into pid;
    if pid is null then raise exception 'Ese jugador ya tiene dueño.'; end if;
  end if;
  return pid;
end $$;

-- Votar: igual que antes, pero los invitados quedan afuera (ni MVP ni nota).
create or replace function public.cast_vote(p_match uuid, p_mvp uuid, p_ratings jsonb) returns void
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
    where mp.match_id = p_match and p.user_id = auth.uid() and not p.is_guest;
  if voter is null then raise exception 'Solo votan los que jugaron el partido.'; end if;
  if exists (select 1 from ballots where match_id = p_match and voter_player_id = voter) then
    raise exception 'Ya votaste en este partido.';
  end if;
  if p_mvp = voter then raise exception 'No te podés votar como MVP.'; end if;
  if exists (select 1 from players where id = p_mvp and is_guest) then
    raise exception 'Los invitados no pueden ser MVP.';
  end if;
  if not exists (select 1 from match_players where match_id = p_match and player_id = p_mvp) then
    raise exception 'El MVP tiene que ser alguien que jugó.';
  end if;

  select array_agg(mp.player_id) into others from match_players mp join players p on p.id = mp.player_id
    where mp.match_id = p_match and mp.player_id <> voter and not p.is_guest;
  if p_ratings ? voter::text then raise exception 'No te podés poner nota.'; end if;
  for k in select jsonb_object_keys(p_ratings) loop
    if not (k::uuid = any (others)) then raise exception 'Hay notas para alguien que no jugó (o para un invitado).'; end if;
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

-- Estado de la votación: el quórum se cuenta sin invitados.
-- no_account: jugadores del club que jugaron y no tienen cuenta (no pueden votar pero cuentan).
-- guests: cuántos invitados jugaron (solo informativo).
drop function public.vote_status(uuid);
create function public.vote_status(p_match uuid)
returns table (status text, votes int, needed int, i_voted boolean, no_account int, guests int)
language plpgsql stable security definer set search_path = public as $$
declare m matches; n_players int; n_votes int; mine boolean; n_no_account int; n_guests int;
begin
  select * into m from matches where id = p_match;
  if m is null or not is_member(m.club_id) then raise exception 'No tenés acceso a este partido.'; end if;
  select count(*) filter (where not p.is_guest),
         count(*) filter (where not p.is_guest and p.user_id is null),
         count(*) filter (where p.is_guest)
    into n_players, n_no_account, n_guests
    from match_players mp join players p on p.id = mp.player_id where mp.match_id = p_match;
  select count(*) into n_votes from ballots where match_id = p_match;
  select exists (select 1 from ballots b join players p on p.id = b.voter_player_id
                 where b.match_id = p_match and p.user_id = auth.uid()) into mine;
  needed := quorum_needed(n_players);
  votes := n_votes;
  i_voted := mine;
  no_account := n_no_account;
  guests := n_guests;
  if now() < m.votes_close_at then status := 'open';
  elsif n_votes < needed then status := 'no_quorum';
  else status := 'done';
  end if;
  return next;
end $$;

-- Resultados: los invitados no aparecen (no tienen nota ni pueden ser MVP).
create or replace function public.match_results(p_match uuid)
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
    from match_players mp join players p on p.id = mp.player_id
      left join avgs using (player_id) left join mv using (player_id)
    where mp.match_id = p_match and not p.is_guest
  ), top_votes as (
    select player_id, a from base where v = (select max(v) from base) and v > 0
  )
  select b.player_id, b.a, b.v,
         b.player_id in (select t.player_id from top_votes t where t.a = (select max(a) from top_votes))
  from base b;
end $$;

revoke execute on function public.add_guests(uuid) from public, anon, authenticated;
revoke execute on function public.clubs_add_guests() from public, anon, authenticated;
revoke execute on function public.quorum_needed(int) from public, anon;
revoke execute on function public.vote_status(uuid) from public, anon;
grant execute on function public.quorum_needed(int) to authenticated;
grant execute on function public.vote_status(uuid) to authenticated;
