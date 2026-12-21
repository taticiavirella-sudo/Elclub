// Convierte el "respaldo de datos" que descarga el prototipo (La Chiquileague)
// al formato de la app nueva, para no perder los partidos ya jugados.
import type { Match, PlayerLine } from "./types";

interface ProtoLine { p: string; g?: number; a?: number }
interface ProtoMatch {
  id: string; date: string; time?: string; venue?: string | null;
  ta?: string; tb?: string; sa: number | null; sb: number | null;
  mvp?: string | null; pa?: ProtoLine[]; pb?: ProtoLine[];
}
export interface ProtoBackup {
  app?: string;
  roster: { id: string; name: string; o?: number }[];
  matches: ProtoMatch[];
  official?: unknown[];
}

export interface ImportResult {
  players: { id: string; name: string }[];
  matches: Match[];
  /** Avisos para mostrarle al admin (datos raros que se corrigieron o se saltearon). */
  warnings: string[];
}

const toLine = (l: ProtoLine): PlayerLine => ({ playerId: l.p, goals: l.g ?? 0, assists: l.a ?? 0 });

export function importPrototype(backup: ProtoBackup): ImportResult {
  if (!backup || !Array.isArray(backup.roster) || !Array.isArray(backup.matches))
    throw new Error("El archivo no parece un respaldo del prototipo.");
  const warnings: string[] = [];
  const known = new Set(backup.roster.map((r) => r.id));
  const players = [...backup.roster]
    .sort((a, b) => (a.o ?? 0) - (b.o ?? 0))
    .map((r) => ({ id: r.id, name: String(r.name).trim() }));

  const matches: Match[] = [];
  for (const m of backup.matches) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date ?? "")) {
      warnings.push(`Partido ${m.id}: fecha inválida, se salteó.`);
      continue;
    }
    const clean = (lines: ProtoLine[] = []) =>
      lines.filter((l) => {
        if (known.has(l.p)) return true;
        warnings.push(`Partido del ${m.date}: jugador desconocido (${l.p}), se quitó.`);
        return false;
      }).map(toLine);
    matches.push({
      id: m.id,
      date: m.date,
      scoreA: m.sa ?? null,
      scoreB: m.sb ?? null,
      teamA: clean(m.pa),
      teamB: clean(m.pb),
      // En el prototipo el MVP lo elegía el admin. Lo conservamos como dato histórico.
      mvpIds: m.mvp && known.has(m.mvp) ? [m.mvp] : [],
    });
  }
  if (backup.official?.length)
    warnings.push(`${backup.official.length} partidos oficiales no se importaron todavía (llegan en una versión posterior).`);
  return { players, matches, warnings };
}
