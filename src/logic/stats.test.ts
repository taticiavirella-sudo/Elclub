import { describe, expect, it } from "vitest";
import { computeTable, minMatchesForEffectiveness, sortTable } from "./stats";
import { guest, line, match } from "./helpers.test-utils";

const byId = (rows: ReturnType<typeof computeTable>) => Object.fromEntries(rows.map((r) => [r.playerId, r]));

describe("computeTable", () => {
  const ms = [
    match("2026-01-04", 3, 1, [line("ana", 2, 1), line("beto", 1)], [line("caro", 1), line("dani")], ["ana"]),
    match("2026-01-11", 2, 2, [line("ana"), line("caro", 2)], [line("beto", 1, 1), line("dani", 1)]),
    match("2026-01-18", 0, 1, [line("ana")], [line("beto", 1)], ["beto"]),
    match("2026-01-25", null, null, [line("ana")], [line("beto")]), // no se jugó todavía
  ];

  it("suma PJ, G, E, P, puntos, goles y asistencias", () => {
    const t = byId(computeTable(ms));
    expect(t.ana).toMatchObject({ played: 3, won: 1, drawn: 1, lost: 1, points: 4, goals: 2, assists: 1, mvps: 1 });
    expect(t.beto).toMatchObject({ played: 3, won: 2, drawn: 1, lost: 0, points: 7, goals: 3, assists: 1, mvps: 1 });
    expect(t.dani).toMatchObject({ played: 2, won: 0, drawn: 1, lost: 1, points: 1 });
  });

  it("efectividad = puntos obtenidos / puntos posibles", () => {
    const t = byId(computeTable(ms));
    expect(t.ana.effectiveness).toBeCloseTo(4 / 9);
    expect(t.beto.effectiveness).toBeCloseTo(7 / 9);
  });

  it("sin el 51% de asistencia no hay efectividad", () => {
    // 3 partidos jugados -> hacen falta 2. Caro y Dani jugaron 2: entran.
    expect(minMatchesForEffectiveness(3)).toBe(2);
    expect(minMatchesForEffectiveness(10)).toBe(6);
    const four = [...ms, match("2026-02-01", 1, 0, [line("ana")], [line("beto")])];
    const t = byId(computeTable(four)); // 4 jugados -> hacen falta 3
    expect(t.caro.effectiveness).toBeNull();
    expect(t.ana.effectiveness).not.toBeNull();
  });

  it("calcula G+A y promedios por partido", () => {
    const t = byId(computeTable(ms));
    expect(t.beto.goalsPlusAssists).toBe(4);
    expect(t.beto.goalsPerMatch).toBeCloseTo(1);
    expect(t.beto.goalsPlusAssistsPerMatch).toBeCloseTo(4 / 3);
  });

  it("filtra por período", () => {
    const t = byId(computeTable(ms, { from: "2026-01-10", to: "2026-01-12" }));
    expect(t.ana.played).toBe(1);
    expect(t.ana.effectiveness).toBeCloseTo(1 / 3);
  });
});

describe("nota promedio", () => {
  it("promedia las notas por partido del período y deja null si no tiene", () => {
    const ms = [
      match("2026-01-04", 1, 0, [line("a")], [line("b")]),
      match("2026-02-04", 1, 0, [line("a")], [line("b")]),
    ];
    const ratings = [
      { matchId: ms[0].id, playerId: "a", rating: 8 },
      { matchId: ms[1].id, playerId: "a", rating: 6 },
    ];
    expect(byId(computeTable(ms, {}, ratings)).a.avgRating).toBeCloseTo(7);
    expect(byId(computeTable(ms, { to: "2026-01-31" }, ratings)).a.avgRating).toBeCloseTo(8);
    expect(byId(computeTable(ms, {}, ratings)).b.avgRating).toBeNull();
  });
});

describe("sortTable", () => {
  it("ordena por columna y deja los sin efectividad al final", () => {
    const rows = computeTable([
      match("2026-01-04", 1, 0, [line("a")], [line("b")]),
      match("2026-01-11", 1, 0, [line("a")], [line("b")]),
      match("2026-01-18", 0, 0, [line("c")], [line("b")]),
    ]);
    expect(sortTable(rows, "effectiveness").map((r) => r.playerId)).toEqual(["a", "b", "c"]);
    expect(sortTable(rows, "effectiveness", "asc").map((r) => r.playerId)).toEqual(["b", "a", "c"]);
    expect(sortTable(rows, "played").map((r) => r.playerId)[0]).toBe("b");
  });
});

describe("invitados en la tabla", () => {
  it("no aparecen, pero el partido cuenta para los demás", () => {
    const t = byId(computeTable([match("2026-02-01", 2, 1, [line("ana", 1), guest("g1", 1)], [line("beto", 1)], ["g1"])]));
    expect(t.g1).toBeUndefined();
    expect(t.ana).toMatchObject({ played: 1, won: 1, goals: 1, mvps: 0 });
  });
});
