// Tipos básicos que usa toda la lógica. No dependen de la base de datos
// ni de la pantalla: son datos simples.

/** Lo que hizo un jugador en un partido. */
export interface PlayerLine {
  playerId: string;
  goals: number;
  assists: number;
}

/** Un partido del club (los "semanales", los que cuentan para la tabla). */
export interface Match {
  id: string;
  /** Fecha del partido en formato AAAA-MM-DD. */
  date: string;
  /** Goles del equipo A y del equipo B. null = todavía no se jugó. */
  scoreA: number | null;
  scoreB: number | null;
  teamA: PlayerLine[];
  teamB: PlayerLine[];
  /** MVP que salió de la votación. Puede haber más de uno si empataron. */
  mvpIds: string[];
}

export type Result = "W" | "D" | "L";

export const isPlayed = (m: Match): boolean => m.scoreA !== null && m.scoreB !== null;
