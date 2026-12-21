-- Ajustes después de la primera prueba real.

-- Desvincular una cuenta de un jugador (por ejemplo, si alguien eligió el nombre equivocado).
-- Lo puede hacer el admin del club o la misma persona con su propio jugador.
create function public.unclaim_player(p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p players;
begin
  select * into p from players where id = p_player;
  if p is null then raise exception 'El jugador no existe.'; end if;
  if not (is_admin(p.club_id) or p.user_id = auth.uid()) then
    raise exception 'Solo el admin o el mismo jugador pueden hacer esto.';
  end if;
  update players set user_id = null where id = p_player;
end $$;

-- Nota promedio de cada jugador en los partidos con votación terminada (para tabla y perfil).
-- Devuelve la suma de los promedios por partido y cuántos partidos, para poder filtrar por fecha en la app.
create function public.club_ratings(p_club uuid)
returns table (match_id uuid, played_on date, player_id uuid, avg_rating numeric)
language plpgsql stable security definer set search_path = public as $$
declare mm record;
begin
  if not is_member(p_club) then raise exception 'No sos miembro de este club.'; end if;
  for mm in select id, matches.played_on as d from matches where club_id = p_club and score_a is not null loop
    return query select mm.id, mm.d, r.player_id, r.avg_rating from match_results(mm.id) r where r.mvp_votes >= 0 and r.avg_rating > 0;
  end loop;
end $$;

revoke execute on function public.unclaim_player(uuid) from public, anon;
revoke execute on function public.club_ratings(uuid) from public, anon;
grant execute on function public.unclaim_player(uuid) to authenticated;
grant execute on function public.club_ratings(uuid) to authenticated;

-- Quórum: 70% de TODOS los que jugaron (tengan cuenta o no), redondeando para arriba.
-- Con 10 jugadores hacen falta 7 votos.
-- vote_status ahora también devuelve cuántos de los que jugaron todavía no tienen cuenta,
-- para mostrarlo en el partido (si son muchos, el quórum no se alcanza).
drop function public.vote_status(uuid);
create function public.vote_status(p_match uuid)
returns table (status text, votes int, needed int, i_voted boolean, no_account int)
language plpgsql stable security definer set search_path = public as $$
declare m matches; n_players int; n_votes int; mine boolean; n_no_account int;
begin
  select * into m from matches where id = p_match;
  if m is null or not is_member(m.club_id) then raise exception 'No tenés acceso a este partido.'; end if;
  select count(*), count(*) filter (where p.user_id is null) into n_players, n_no_account
    from match_players mp join players p on p.id = mp.player_id where mp.match_id = p_match;
  select count(*) into n_votes from ballots where match_id = p_match;
  select exists (select 1 from ballots b join players p on p.id = b.voter_player_id
                 where b.match_id = p_match and p.user_id = auth.uid()) into mine;
  needed := ceil(n_players * 70 / 100.0);
  votes := n_votes;
  i_voted := mine;
  no_account := n_no_account;
  if now() < m.votes_close_at then status := 'open';
  elsif n_votes < needed then status := 'no_quorum';
  else status := 'done';
  end if;
  return next;
end $$;

revoke execute on function public.vote_status(uuid) from public, anon;
grant execute on function public.vote_status(uuid) to authenticated;
