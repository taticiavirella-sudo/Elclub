// Formatos de fecha y números en castellano (Argentina).
const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MON = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const parse = (d: string) => { const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd); };

/** "2027-01-03" -> "Dom 3 ene" */
export function fmtDate(d: string): string {
  const x = parse(d);
  return `${DAYS[x.getDay()]} ${x.getDate()} ${MON[x.getMonth()]}`;
}

/** "2027-01-03" -> "Enero 2027" */
export function monthLabel(d: string): string {
  const x = parse(d);
  const m = MONTHS[x.getMonth()];
  return `${m[0].toUpperCase()}${m.slice(1)} ${x.getFullYear()}`;
}

/** Fecha y hora local legible: "lun 5 ene, 23:59" */
export function fmtDateTime(iso: string): string {
  const x = new Date(iso);
  const hh = String(x.getHours()).padStart(2, "0"), mm = String(x.getMinutes()).padStart(2, "0");
  return `${DAYS[x.getDay()].toLowerCase()} ${x.getDate()} ${MON[x.getMonth()]}, ${hh}:${mm}`;
}

export const pct = (v: number | null) => (v === null ? "–" : `${Math.round(v * 100)}%`);
export const dec = (v: number) => v.toFixed(2).replace(".", ",");

export function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Año a mostrar por defecto: el actual si tiene partidos; si no, el último que tenga. */
export function defaultYear(dates: string[]): string {
  const now = String(new Date().getFullYear());
  const years = dates.map((d) => d.slice(0, 4));
  if (!years.length || years.includes(now)) return now;
  return years.sort().at(-1)!;
}
