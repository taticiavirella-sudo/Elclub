import type { Match, PlayerLine } from "./types";
export const line = (playerId: string, goals = 0, assists = 0): PlayerLine => ({ playerId, goals, assists });
let n = 0;
export function match(date: string, scoreA: number | null, scoreB: number | null, teamA: PlayerLine[], teamB: PlayerLine[], mvpIds: string[] = []): Match {
  return { id: `m${++n}`, date, scoreA, scoreB, teamA, teamB, mvpIds };
}
export const guest = (playerId: string, goals = 0, assists = 0): PlayerLine => ({ playerId, goals, assists, isGuest: true });
