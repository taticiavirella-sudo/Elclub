// Rachas de un jugador, a partir de sus resultados en orden cronológico.
import { resultFor } from "./stats";
import { isPlayed, type Match, type Result } from "./types";

/** Resultados de un jugador, del partido más viejo al más nuevo. */
export function resultsOf(playerId: string, matches: Match[]): Result[] {
  return matches
    .filter(isPlayed)
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((m): Result[] => {
      if (m.teamA.some((l) => l.playerId === playerId)) return [resultFor(m.scoreA!, m.scoreB!)];
      if (m.teamB.some((l) => l.playerId === playerId)) return [resultFor(m.scoreB!, m.scoreA!)];
      return [];
    });
}

function best(results: Result[], ok: (r: Result) => boolean): number {
  let top = 0, cur = 0;
  for (const r of results) {
    cur = ok(r) ? cur + 1 : 0;
    top = Math.max(top, cur);
  }
  return top;
}

function current(results: Result[], ok: (r: Result) => boolean): number {
  let n = 0;
  for (let i = results.length - 1; i >= 0 && ok(results[i]); i--) n++;
  return n;
}

export interface Streaks {
  currentWins: number;
  bestWins: number;
  currentUnbeaten: number;
  bestUnbeaten: number;
}

export function streaks(results: Result[]): Streaks {
  const win = (r: Result) => r === "W";
  const unbeaten = (r: Result) => r !== "L";
  return {
    currentWins: current(results, win),
    bestWins: best(results, win),
    currentUnbeaten: current(results, unbeaten),
    bestUnbeaten: best(results, unbeaten),
  };
}
