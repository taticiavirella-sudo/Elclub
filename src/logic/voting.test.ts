import { describe, expect, it } from "vitest";
import { quorumFor, tally, validateBallot, type Ballot } from "./voting";
import { line, match } from "./helpers.test-utils";

const m = match("2026-01-04", 3, 2, [line("a"), line("b")], [line("c"), line("d")]);
const ballot = (voterId: string, mvpId: string, rate = 7): Ballot => ({
  voterId, mvpId,
  ratings: Object.fromEntries(["a", "b", "c", "d"].filter((p) => p !== voterId).map((p) => [p, rate])),
});

describe("validateBallot", () => {
  it("acepta un voto correcto", () => {
    expect(validateBallot(m, ballot("a", "c"), [])).toBeNull();
  });
  it("solo votan los que jugaron", () => {
    expect(validateBallot(m, ballot("z", "a"), [])).toMatch(/jugaron/);
  });
  it("no se puede votar dos veces", () => {
    expect(validateBallot(m, ballot("a", "c"), ["a"])).toMatch(/Ya votaste/);
  });
  it("nadie se vota a sí mismo", () => {
    expect(validateBallot(m, ballot("a", "a"), [])).toMatch(/MVP/);
    const b = ballot("a", "c");
    b.ratings.a = 10;
    expect(validateBallot(m, b, [])).toMatch(/nota/);
  });
  it("hay que ponerle nota a todos y entre 1 y 10", () => {
    const b = ballot("a", "c");
    delete b.ratings.d;
    expect(validateBallot(m, b, [])).toMatch(/Falta/);
    expect(validateBallot(m, ballot("a", "c", 11), [])).toMatch(/1 a 10/);
    expect(validateBallot(m, ballot("a", "c", 6.5), [])).toMatch(/1 a 10/);
  });
});

describe("tally", () => {
  const closes = "2026-01-06T23:59:00Z";
  it("el quórum es el 75% de los que pueden votar, redondeando para arriba, mínimo 3", () => {
    expect(quorumFor(4)).toBe(3);
    expect(quorumFor(2)).toBe(3);
    expect(quorumFor(10)).toBe(8);
    expect(quorumFor(14)).toBe(11);
  });
  it("mientras está abierta no muestra resultados", () => {
    expect(tally(m, [ballot("a", "c")], closes, "2026-01-05T10:00:00Z")).toEqual({ status: "open", votes: 1, needed: 3 });
  });
  it("si no llega al quórum no hay MVP", () => {
    const r = tally(m, [ballot("a", "c"), ballot("b", "c")], closes, "2026-01-07T00:00:00Z");
    expect(r.status).toBe("no_quorum");
  });
  it("con quórum sale el MVP y la nota promedio", () => {
    const r = tally(m, [ballot("a", "c", 8), ballot("b", "c", 6), ballot("d", "a", 7)], closes, "2026-01-07T00:00:00Z");
    expect(r.status).toBe("done");
    if (r.status !== "done") return;
    expect(r.mvpIds).toEqual(["c"]);
    expect(r.avgRatings.c).toBeCloseTo(7);
  });
  it("empate en MVP: gana la mejor nota promedio", () => {
    // a y c tienen 2 votos cada uno, pero c tiene mejor nota promedio.
    const fromA = ballot("a", "c");
    fromA.ratings.c = 9;
    const r = tally(m, [fromA, ballot("b", "a"), ballot("c", "a"), ballot("d", "c")], closes, "2026-01-07T00:00:00Z");
    expect(r.status === "done" && r.mvpIds).toEqual(["c"]);
  });
  it("empate total: MVP compartido", () => {
    const r = tally(m, [ballot("a", "c"), ballot("c", "a"), ballot("b", "a"), ballot("d", "c")], closes, "2026-01-07T00:00:00Z");
    expect(r.status === "done" && r.mvpIds).toEqual(["a", "c"]);
  });
});
