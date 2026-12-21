import { describe, expect, it } from "vitest";
import { importPrototype } from "./importPrototype";

describe("importPrototype", () => {
  it("convierte el respaldo del prototipo", () => {
    const r = importPrototype({
      app: "la-chiquileague",
      roster: [{ id: "x", name: " Beto ", o: 2 }, { id: "y", name: "Ana", o: 1 }],
      matches: [
        { id: "m1", date: "2026-12-07", ta: "Negro", tb: "Amarillo", sa: 4, sb: 3, mvp: "y",
          pa: [{ p: "y", g: 3, a: 1 }], pb: [{ p: "x", g: 2 }, { p: "fantasma", g: 1 }] },
        { id: "m2", date: "mal", sa: 1, sb: 0 },
      ],
      official: [{}],
    });
    expect(r.players).toEqual([{ id: "y", name: "Ana" }, { id: "x", name: "Beto" }]);
    expect(r.matches).toHaveLength(1);
    expect(r.matches[0]).toMatchObject({ scoreA: 4, scoreB: 3, mvpIds: ["y"] });
    expect(r.matches[0].teamB).toEqual([{ playerId: "x", goals: 2, assists: 0 }]);
    expect(r.warnings).toHaveLength(3);
  });
  it("rechaza archivos que no son respaldos", () => {
    expect(() => importPrototype({} as never)).toThrow(/respaldo/);
  });
});
