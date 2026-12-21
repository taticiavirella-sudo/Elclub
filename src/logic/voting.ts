// Votación de MVP y notas después de cada partido.
//
// Reglas decididas:
// - Votan solo los que jugaron el partido.
// - Nadie se vota a sí mismo (ni como MVP ni con nota).
// - El voto es anónimo: el resultado no dice quién votó qué.
// - La votación cierra en la fecha que fija el admin al cargar el partido.
// - Hace falta que vote al menos el 70% de los jugadores del club que jugaron (tengan cuenta o no). Si no se llega, no hay MVP ni notas.
// - Invitados (máximo 3 por partido): no votan, no reciben nota, no cuentan para el quórum y no pueden ser MVP.
//
// Reglas que todavía NO definió Santino y acá van con un valor provisorio:
// - Escala de notas: enteros de 1 a 10.
// - Empate en MVP: gana el de mejor nota promedio; si siguen empatados, MVP compartido.
// - Los resultados se muestran recién cuando cierra la votación.
import type { Match } from "./types";

/** Quórum: 70% de los que jugaron, redondeando para arriba. */
export const QUORUM_PERCENT = 70;
export const MIN_RATING = 1;
export const MAX_RATING = 10;

export interface Ballot {
  voterId: string;
  mvpId: string;
  /** Nota para cada uno de los otros jugadores del partido: playerId -> nota. */
  ratings: Record<string, number>;
}

/** Jugadores del club que jugaron el partido (sin invitados): son los que votan y reciben nota. */
export const playersOf = (m: Match): string[] =>
  [...m.teamA, ...m.teamB].filter((l) => !l.isGuest).map((l) => l.playerId);

export const guestsOf = (m: Match): string[] =>
  [...m.teamA, ...m.teamB].filter((l) => l.isGuest).map((l) => l.playerId);

/** Máximo de invitados por partido. */
export const MAX_GUESTS = 3;

/** Votos necesarios para que la votación valga. Cuenta con enteros para evitar errores de redondeo (10 × 0,7 = 7,0000001). */
export const quorumFor = (playerCount: number): number => Math.ceil((playerCount * QUORUM_PERCENT) / 100);

/** Devuelve un mensaje de error si el voto no es válido, o null si está bien. */
export function validateBallot(match: Match, ballot: Ballot, alreadyVoted: string[]): string | null {
  const players = playersOf(match);
  if (!players.includes(ballot.voterId)) return "Solo votan los que jugaron el partido.";
  if (alreadyVoted.includes(ballot.voterId)) return "Ya votaste en este partido.";
  if (ballot.mvpId === ballot.voterId) return "No te podés votar como MVP.";
  if (guestsOf(match).includes(ballot.mvpId)) return "Los invitados no pueden ser MVP.";
  if (!players.includes(ballot.mvpId)) return "El MVP tiene que ser alguien que jugó.";
  if (ballot.voterId in ballot.ratings) return "No te podés poner nota.";
  const others = players.filter((p) => p !== ballot.voterId);
  for (const p of others) {
    const r = ballot.ratings[p];
    if (r === undefined) return "Falta ponerle nota a todos los que jugaron.";
    if (!Number.isInteger(r) || r < MIN_RATING || r > MAX_RATING)
      return `Las notas van de ${MIN_RATING} a ${MAX_RATING}.`;
  }
  if (Object.keys(ballot.ratings).some((p) => !others.includes(p)))
    return "Hay notas para alguien que no jugó.";
  return null;
}

export type VoteOutcome =
  | { status: "open"; votes: number; needed: number }
  | { status: "no_quorum"; votes: number; needed: number }
  | { status: "done"; votes: number; needed: number; mvpIds: string[]; avgRatings: Record<string, number> };

/**
 * Calcula el resultado de la votación.
 * @param closesAt momento de cierre que fijó el admin (ISO).
 * @param now momento actual (ISO). Se pasa de afuera para poder testearlo.
 */
export function tally(match: Match, ballots: Ballot[], closesAt: string, now: string): VoteOutcome {
  const needed = quorumFor(playersOf(match).length);
  const votes = ballots.length;
  if (now < closesAt) return { status: "open", votes, needed };
  if (votes < needed) return { status: "no_quorum", votes, needed };

  const sum: Record<string, number> = {}, count: Record<string, number> = {};
  for (const b of ballots)
    for (const [p, r] of Object.entries(b.ratings)) {
      sum[p] = (sum[p] ?? 0) + r;
      count[p] = (count[p] ?? 0) + 1;
    }
  const avgRatings: Record<string, number> = {};
  for (const p of Object.keys(sum)) avgRatings[p] = sum[p] / count[p];

  const mvpVotes: Record<string, number> = {};
  for (const b of ballots) mvpVotes[b.mvpId] = (mvpVotes[b.mvpId] ?? 0) + 1;
  const top = Math.max(...Object.values(mvpVotes));
  let mvpIds = Object.keys(mvpVotes).filter((p) => mvpVotes[p] === top);
  if (mvpIds.length > 1) {
    const bestAvg = Math.max(...mvpIds.map((p) => avgRatings[p] ?? 0));
    mvpIds = mvpIds.filter((p) => (avgRatings[p] ?? 0) === bestAvg);
  }
  return { status: "done", votes, needed, mvpIds: mvpIds.sort(), avgRatings };
}
