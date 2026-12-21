import { describe, expect, it } from "vitest";
import { resultsOf, streaks } from "./streaks";
import { line, match } from "./helpers.test-utils";

describe("rachas", () => {
  it("calcula racha actual y mejor racha", () => {
    expect(streaks(["W", "W", "W", "L", "D", "W", "W"])).toEqual({
      currentWins: 2, bestWins: 3, currentUnbeaten: 3, bestUnbeaten: 3,
    });
    expect(streaks([])).toEqual({ currentWins: 0, bestWins: 0, currentUnbeaten: 0, bestUnbeaten: 0 });
  });

  it("ordena los partidos por fecha y salta los que no jugó", () => {
    const ms = [
      match("2026-01-18", 0, 1, [line("ana")], [line("beto")]),
      match("2026-01-04", 2, 0, [line("ana")], [line("beto")]),
      match("2026-01-11", 1, 1, [line("caro")], [line("beto")]),
      match("2026-01-25", null, null, [line("ana")], [line("beto")]),
    ];
    expect(resultsOf("ana", ms)).toEqual(["W", "L"]);
    expect(resultsOf("beto", ms)).toEqual(["L", "D", "W"]);
  });
});
