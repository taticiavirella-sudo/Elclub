// Tabla anual: suma las estadísticas de todos los partidos jugados en un período.
import { isPlayed, type Match, type Result } from "./types";

/** Puntos por resultado, como en cualquier tabla de fútbol. */
export const POINTS: Record<Result, number> = { W: 3, D: 1, L: 0 };

/** Para entrar en la efectividad hay que haber jugado al menos este porcentaje de los partidos. */
export const MIN_ATTENDANCE = 0.51;

export interface TableRow {
  playerId: string;
  played: number; // PJ
  won: number; // G
  drawn: number; // E
  lost: number; // P
  points: number; // Puntos (3/1/0)
  /** Puntos obtenidos / puntos posibles, de 0 a 1. null si no llega a la asistencia mínima. */
  effectiveness: number | null;
  goals: number;
  assists: number;
  goalsPlusAssists: number; // G+A
  goalsPerMatch: number; // GxP
  goalsPlusAssistsPerMatch: number; // G+AxP
  mvps: number;
  /** Nota promedio de la votación (promedio de sus notas por partido). null si no tiene notas. */
  avgRating: number | null;
}

/** Nota promedio que sacó un jugador en un partido (sale de la votación cerrada). */
export interface MatchRating {
  matchId: string;
  playerId: string;
  rating: number;
}

export interface Period {
  /** Desde (incluido), AAAA-MM-DD. */
  from?: string;
  /** Hasta (incluido), AAAA-MM-DD. */
  to?: string;
}

export const inPeriod = (date: string, p: Period): boolean =>
  (!p.from || date >= p.from) && (!p.to || date <= p.to);

export function resultFor(own: number, other: number): Result {
  if (own > other) return "W";
  if (own === other) return "D";
  return "L";
}

/** Cuántos partidos hacen falta para entrar en la efectividad, dado el total del período. */
export const minMatchesForEffectiveness = (totalMatches: number): number =>
  Math.ceil(totalMatches * MIN_ATTENDANCE);

export function computeTable(matches: Match[], period: Period = {}, ratings: MatchRating[] = []): TableRow[] {
  const played = matches.filter((m) => isPlayed(m) && inPeriod(m.date, period));
  const rows = new Map<string, TableRow>();
  const row = (id: string): TableRow => {
    let r = rows.get(id);
    if (!r) {
      r = {
        playerId: id, played: 0, won: 0, drawn: 0, lost: 0, points: 0, effectiveness: null,
        goals: 0, assists: 0, goalsPlusAssists: 0, goalsPerMatch: 0, goalsPlusAssistsPerMatch: 0, mvps: 0, avgRating: null,
      };
      rows.set(id, r);
    }
    return r;
  };

  for (const m of played) {
    const sides = [
      { lines: m.teamA, res: resultFor(m.scoreA!, m.scoreB!) },
      { lines: m.teamB, res: resultFor(m.scoreB!, m.scoreA!) },
    ];
    for (const { lines, res } of sides) {
      for (const line of lines) {
        if (line.isGuest) continue; // los invitados no entran en la tabla
        const r = row(line.playerId);
        r.played++;
        if (res === "W") r.won++;
        else if (res === "D") r.drawn++;
        else r.lost++;
        r.points += POINTS[res];
        r.goals += line.goals;
        r.assists += line.assists;
      }
    }
    const guests = new Set([...m.teamA, ...m.teamB].filter((l) => l.isGuest).map((l) => l.playerId));
    for (const id of m.mvpIds) if (!guests.has(id)) row(id).mvps++;
  }

  const inPlayed = new Set(played.map((m) => m.id));
  const rSum = new Map<string, { sum: number; n: number }>();
  for (const r of ratings) {
    if (!inPlayed.has(r.matchId)) continue;
    const e = rSum.get(r.playerId) ?? { sum: 0, n: 0 };
    e.sum += r.rating; e.n++;
    rSum.set(r.playerId, e);
  }

  const minPlayed = minMatchesForEffectiveness(played.length);
  for (const r of rows.values()) {
    r.goalsPlusAssists = r.goals + r.assists;
    r.goalsPerMatch = r.played ? r.goals / r.played : 0;
    r.goalsPlusAssistsPerMatch = r.played ? r.goalsPlusAssists / r.played : 0;
    const rs = rSum.get(r.playerId);
    r.avgRating = rs ? rs.sum / rs.n : null;
    r.effectiveness = r.played > 0 && r.played >= minPlayed ? r.points / (r.played * POINTS.W) : null;
  }
  return [...rows.values()];
}

export type SortKey = Exclude<keyof TableRow, "playerId">;

/**
 * Ordena la tabla por una columna. Los que no tienen valor (efectividad null) van siempre al final.
 * Desempate: más puntos, después más G+A, después más partidos.
 */
export function sortTable(rows: TableRow[], key: SortKey, dir: "asc" | "desc" = "desc"): TableRow[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((p, q) => {
    const a = p[key], b = q[key];
    if (a === null && b === null) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    if (a !== b) return sign * ((a as number) - (b as number));
    return q.points - p.points || q.goalsPlusAssists - p.goalsPlusAssists || q.played - p.played;
  });
}
