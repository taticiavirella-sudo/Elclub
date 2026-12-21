// Todas las lecturas y escrituras a la base de datos pasan por acá.
// Las pantallas no hablan con Supabase directamente: llaman a estas funciones.
import type { Match, PlayerLine } from "@/logic/types";
import type { ImportResult } from "@/logic/importPrototype";
import type { MatchRating } from "@/logic/stats";
import { supabase } from "./supabase";

export interface Club {
  id: string;
  name: string;
  invite_code: string;
}

export interface Player {
  id: string;
  name: string;
  user_id: string | null;
}

export interface ClubDetail {
  club: Club;
  isAdmin: boolean;
  /** Jugadores del club (sin invitados). */
  players: Player[];
  /** Invitado 1, 2 y 3: siempre existen, no votan ni entran en la tabla. */
  guests: Player[];
  myPlayerId: string | null;
}

/** Partido con los datos extra que necesita la pantalla (nombres de equipo, cancha, cierre). */
export interface MatchFull extends Match {
  clubId: string;
  kickoff: string | null;
  venue: string | null;
  format: 5 | 7 | 8;
  teamAName: string;
  teamBName: string;
  votesCloseAt: string;
}

export interface VoteStatus {
  status: "open" | "no_quorum" | "done";
  votes: number;
  needed: number;
  i_voted: boolean;
  /** Cuántos de los que jugaron todavía no tienen cuenta (no pueden votar). */
  no_account: number;
  /** Cuántos invitados jugaron (no votan ni cuentan para el quórum). */
  guests: number;
}

export interface PlayerResult {
  player_id: string;
  avg_rating: number;
  mvp_votes: number;
  is_mvp: boolean;
}

export type AttendanceStatus = "yes" | "no" | "maybe";

function check<T>(res: { data: T; error: unknown }): NonNullable<T> {
  if (res.error) throw res.error;
  return (res.data ?? []) as NonNullable<T>;
}

// ---------- perfil ----------

export async function getMyName(userId: string): Promise<string | null> {
  const { data, error } = await supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle();
  if (error) throw error;
  return data?.display_name ?? null;
}

export async function saveMyName(userId: string, name: string) {
  check(await supabase.from("profiles").upsert({ id: userId, display_name: name.trim() }));
}

// ---------- clubes ----------

export async function getMyClubs(): Promise<Club[]> {
  return check(await supabase.from("clubs").select("id, name, invite_code").order("created_at"));
}

export async function createClub(name: string, myPlayerName: string): Promise<string> {
  return check(await supabase.rpc("create_club", { p_name: name, p_player_name: myPlayerName })) as string;
}

export async function joinClub(code: string): Promise<string> {
  return check(await supabase.rpc("join_club", { p_code: code })) as string;
}

export async function getClub(clubId: string, userId: string): Promise<ClubDetail> {
  const club = check(await supabase.from("clubs").select("id, name, invite_code").eq("id", clubId).single());
  const me = check(
    await supabase.from("club_members").select("role").eq("club_id", clubId).eq("user_id", userId).single(),
  );
  const all = check(
    await supabase.from("players").select("id, name, user_id, is_guest").eq("club_id", clubId).order("name"),
  ) as (Player & { is_guest: boolean })[];
  const strip = ({ is_guest: _g, ...p }: Player & { is_guest: boolean }): Player => p;
  const players = all.filter((p) => !p.is_guest).map(strip);
  return {
    club,
    isAdmin: me.role === "admin",
    players,
    guests: all.filter((p) => p.is_guest).map(strip),
    myPlayerId: players.find((p) => p.user_id === userId)?.id ?? null,
  };
}

export async function addPlayer(clubId: string, name: string) {
  check(await supabase.from("players").insert({ club_id: clubId, name: name.trim() }));
}

/** "Este soy yo". playerId null = crear un jugador nuevo con mi nombre. */
export async function claimPlayer(clubId: string, playerId: string | null, newName?: string) {
  check(await supabase.rpc("claim_player", { p_club: clubId, p_player: playerId, p_new_name: newName ?? null }));
}

/** Desvincular la cuenta de un jugador (admin, o uno mismo). */
export async function unclaimPlayer(playerId: string) {
  check(await supabase.rpc("unclaim_player", { p_player: playerId }));
}

// ---------- partidos ----------

interface MatchRow {
  id: string; club_id: string; played_on: string; kickoff: string | null; venue: string | null;
  format: 5 | 7 | 8; team_a_name: string; team_b_name: string;
  score_a: number | null; score_b: number | null; votes_close_at: string;
  match_players: { player_id: string; team: "A" | "B"; goals: number; assists: number; players: { is_guest: boolean } | null }[];
}

const MATCH_COLUMNS =
  "id, club_id, played_on, kickoff, venue, format, team_a_name, team_b_name, score_a, score_b, votes_close_at, match_players(player_id, team, goals, assists, players(is_guest))";

function toMatch(r: MatchRow, mvps: Map<string, string[]>): MatchFull {
  const lines = (team: "A" | "B"): PlayerLine[] =>
    r.match_players.filter((l) => l.team === team).map((l) => ({
      playerId: l.player_id, goals: l.goals, assists: l.assists, ...(l.players?.is_guest ? { isGuest: true } : {}),
    }));
  return {
    id: r.id, clubId: r.club_id, date: r.played_on, kickoff: r.kickoff, venue: r.venue, format: r.format,
    teamAName: r.team_a_name, teamBName: r.team_b_name, scoreA: r.score_a, scoreB: r.score_b,
    votesCloseAt: r.votes_close_at, teamA: lines("A"), teamB: lines("B"), mvpIds: mvps.get(r.id) ?? [],
  };
}

async function getMvps(clubId: string): Promise<Map<string, string[]>> {
  const rows = check(await supabase.rpc("club_mvps", { p_club: clubId })) as { match_id: string; player_id: string }[];
  const map = new Map<string, string[]>();
  for (const r of rows ?? []) map.set(r.match_id, [...(map.get(r.match_id) ?? []), r.player_id]);
  return map;
}

export async function getMatches(clubId: string): Promise<MatchFull[]> {
  const [rows, mvps] = await Promise.all([
    supabase.from("matches").select(MATCH_COLUMNS).eq("club_id", clubId).order("played_on", { ascending: false }),
    getMvps(clubId),
  ]);
  return (check(rows) as unknown as MatchRow[]).map((r) => toMatch(r, mvps));
}

export async function getMatch(matchId: string): Promise<MatchFull> {
  const row = check(await supabase.from("matches").select(MATCH_COLUMNS).eq("id", matchId).single()) as unknown as MatchRow;
  return toMatch(row, await getMvps(row.club_id));
}

export interface MatchInput {
  clubId: string;
  date: string;
  kickoff: string | null;
  venue: string | null;
  format: 5 | 7 | 8;
  teamAName: string;
  teamBName: string;
  scoreA: number | null;
  scoreB: number | null;
  votesCloseAt: string;
  teamA: PlayerLine[];
  teamB: PlayerLine[];
}

/** Crea o actualiza un partido (solo admins; la base lo controla). Devuelve el id. */
export async function saveMatch(input: MatchInput, matchId?: string): Promise<string> {
  const row = {
    club_id: input.clubId, played_on: input.date, kickoff: input.kickoff, venue: input.venue, format: input.format,
    team_a_name: input.teamAName, team_b_name: input.teamBName, score_a: input.scoreA, score_b: input.scoreB,
    votes_close_at: input.votesCloseAt,
  };
  let id = matchId;
  if (id) check(await supabase.from("matches").update(row).eq("id", id));
  else id = (check(await supabase.from("matches").insert(row).select("id").single()) as { id: string }).id;
  check(await supabase.from("match_players").delete().eq("match_id", id));
  const lines = [
    ...input.teamA.map((l) => ({ ...l, team: "A" })),
    ...input.teamB.map((l) => ({ ...l, team: "B" })),
  ].map((l) => ({ match_id: id, player_id: l.playerId, team: l.team, goals: l.goals, assists: l.assists }));
  if (lines.length) check(await supabase.from("match_players").insert(lines));
  return id!;
}

export async function deleteMatch(matchId: string) {
  check(await supabase.from("matches").delete().eq("id", matchId));
}

// ---------- votación ----------

export async function getVoteStatus(matchId: string): Promise<VoteStatus> {
  const rows = check(await supabase.rpc("vote_status", { p_match: matchId })) as VoteStatus[];
  return rows[0];
}

export async function getResults(matchId: string): Promise<PlayerResult[]> {
  const rows = check(await supabase.rpc("match_results", { p_match: matchId })) as PlayerResult[];
  return (rows ?? []).map((r) => ({ ...r, avg_rating: Number(r.avg_rating) }));
}

export async function castVote(matchId: string, mvpId: string, ratings: Record<string, number>) {
  check(await supabase.rpc("cast_vote", { p_match: matchId, p_mvp: mvpId, p_ratings: ratings }));
}

/** Notas promedio por jugador y partido (solo votaciones cerradas con quórum). */
export async function getRatings(clubId: string): Promise<MatchRating[]> {
  const rows = check(await supabase.rpc("club_ratings", { p_club: clubId })) as { match_id: string; player_id: string; avg_rating: number }[];
  return (rows ?? []).map((r) => ({ matchId: r.match_id, playerId: r.player_id, rating: Number(r.avg_rating) }));
}

// ---------- asistencia ----------

export async function getAttendance(matchId: string): Promise<{ player_id: string; status: AttendanceStatus }[]> {
  return check(await supabase.from("attendance").select("player_id, status").eq("match_id", matchId));
}

export async function setAttendance(matchId: string, playerId: string, status: AttendanceStatus) {
  check(
    await supabase
      .from("attendance")
      .upsert({ match_id: matchId, player_id: playerId, status, updated_at: new Date().toISOString() }),
  );
}

// ---------- importar del prototipo ----------

/**
 * Guarda en el club los jugadores y partidos del respaldo del prototipo.
 * Los jugadores con el mismo nombre que uno existente se reutilizan.
 * Los partidos importados se marcan con la votación ya cerrada y conservan el MVP que eligió el admin.
 */
export async function saveImport(clubId: string, data: ImportResult): Promise<{ players: number; matches: number }> {
  const existing = check(await supabase.from("players").select("id, name").eq("club_id", clubId)) as Player[];
  const idMap = new Map<string, string>();
  const norm = (s: string) => s.trim().toLowerCase();
  let newPlayers = 0;
  for (const p of data.players) {
    const found = existing.find((e) => norm(e.name) === norm(p.name));
    if (found) idMap.set(p.id, found.id);
    else {
      const row = check(await supabase.from("players").insert({ club_id: clubId, name: p.name }).select("id").single()) as { id: string };
      idMap.set(p.id, row.id);
      newPlayers++;
    }
  }
  const closed = new Date(0).toISOString();
  for (const m of data.matches) {
    const mapLines = (ls: PlayerLine[]) => ls.map((l) => ({ ...l, playerId: idMap.get(l.playerId)! }));
    const id = await saveMatch({
      clubId, date: m.date, kickoff: null, venue: null, format: 5, teamAName: "Equipo A", teamBName: "Equipo B",
      scoreA: m.scoreA, scoreB: m.scoreB, votesCloseAt: closed, teamA: mapLines(m.teamA), teamB: mapLines(m.teamB),
    });
    const mvp = m.mvpIds[0] && idMap.get(m.mvpIds[0]);
    if (mvp) check(await supabase.from("matches").update({ legacy_mvp_player_id: mvp }).eq("id", id));
  }
  return { players: newPlayers, matches: data.matches.length };
}
