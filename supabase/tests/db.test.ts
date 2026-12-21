// Tests de la base de datos: corren el SQL real en un Postgres en memoria (PGlite)
// y prueban permisos y reglas de votación como si fueran distintos usuarios.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

const MIG = join(__dirname, "..", "migrations");

// Imitación mínima de lo que Supabase trae de fábrica (auth.users, auth.uid(), roles).
const SUPABASE_STUB = `
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth to authenticated, anon;
  grant execute on function auth.uid() to authenticated, anon;
`;
const GRANTS = `
  grant usage on schema public to authenticated;
  grant select, insert, update, delete on all tables in schema public to authenticated;
`;

const U = {
  admin: "00000000-0000-0000-0000-00000000000a",
  ana: "00000000-0000-0000-0000-0000000000a1",
  beto: "00000000-0000-0000-0000-0000000000b1",
  caro: "00000000-0000-0000-0000-0000000000c1",
  intruso: "00000000-0000-0000-0000-0000000000ff",
};

let db: PGlite;

async function as<T = Record<string, unknown>>(uid: string, sql: string, params: unknown[] = []) {
  await db.exec(`reset role; select set_config('test.uid', '${uid}', false); set role authenticated;`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role;");
  }
}
const one = async (uid: string, sql: string, params: unknown[] = []) =>
  Object.values((await as(uid, sql, params))[0] ?? {})[0] as string;

beforeEach(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  for (const f of readdirSync(MIG).sort()) await db.exec(readFileSync(join(MIG, f), "utf8"));
  await db.exec(GRANTS);
  await db.exec(`insert into auth.users values ${Object.values(U).map((u) => `('${u}')`).join(",")}`);
});

/** Crea un club con admin + ana, beto, caro, y un partido jugado entre los 4. */
async function setup(closesInHours = 48) {
  const club = await one(U.admin, "select create_club('Los Pibes', 'Admin')");
  const code = await one(U.admin, "select invite_code from clubs where id = $1", [club]);
  const ids: Record<string, string> = { admin: await one(U.admin, "select id from players where user_id = $1", [U.admin]) };
  for (const n of ["ana", "beto", "caro"] as const) {
    await as(U[n], "select join_club($1)", [code.toLowerCase()]);
    ids[n] = await one(U[n], "select claim_player($1, null, $2)", [club, n]);
  }
  const match = await one(U.admin,
    `insert into matches (club_id, played_on, score_a, score_b, votes_close_at)
     values ($1, '2027-01-03', 3, 2, now() + make_interval(hours => $2)) returning id`, [club, closesInHours]);
  await as(U.admin, `insert into match_players (match_id, player_id, team, goals) values
    ($1,$2,'A',2), ($1,$3,'A',1), ($1,$4,'B',2), ($1,$5,'B',0)`, [match, ids.admin, ids.ana, ids.beto, ids.caro]);
  return { club, code, match, ids };
}
const ratingsFor = (ids: Record<string, string>, voter: string, rate = 7) =>
  JSON.stringify(Object.fromEntries(Object.entries(ids).filter(([n]) => n !== voter).map(([, id]) => [id, rate])));

describe("clubes y permisos", () => {
  it("el que crea el club es admin y el código sirve para unirse", async () => {
    const { club, code } = await setup();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(await one(U.admin, "select role from club_members where club_id=$1 and user_id=$2", [club, U.admin])).toBe("admin");
    expect(await one(U.ana, "select role from club_members where club_id=$1 and user_id=$2", [club, U.ana])).toBe("member");
  });

  it("alguien de afuera no ve nada del club", async () => {
    await setup();
    expect(await as(U.intruso, "select * from clubs")).toHaveLength(0);
    expect(await as(U.intruso, "select * from matches")).toHaveLength(0);
    expect(await as(U.intruso, "select * from players")).toHaveLength(0);
  });

  it("solo el admin carga partidos", async () => {
    const { club } = await setup();
    await expect(as(U.ana, `insert into matches (club_id, played_on, votes_close_at) values ($1, '2027-01-10', now())`, [club]))
      .rejects.toThrow(/row-level security/);
  });

  it("la fecha de cierre de la votación es obligatoria", async () => {
    const { club } = await setup();
    await expect(as(U.admin, `insert into matches (club_id, played_on) values ($1, '2027-01-10')`, [club]))
      .rejects.toThrow(/votes_close_at/);
  });

  it("se puede cargar un partido con fecha pasada", async () => {
    const { club } = await setup();
    await as(U.admin, `insert into matches (club_id, played_on, score_a, score_b, votes_close_at) values ($1, '2027-01-01', 1, 0, now() + interval '2 days')`, [club]);
  });

  it("no se puede reclamar un jugador que ya tiene dueño", async () => {
    const { club, code, ids } = await setup();
    await as(U.intruso, "select join_club($1)", [code]);
    await expect(as(U.intruso, "select claim_player($1, $2)", [club, ids.ana])).rejects.toThrow(/dueño/);
  });
});

describe("votación", () => {
  it("acepta un voto válido y nadie puede leer los votos directamente", async () => {
    const { match, ids } = await setup();
    await as(U.ana, "select cast_vote($1, $2, $3)", [match, ids.beto, ratingsFor(ids, "ana")]);
    expect(await as(U.ana, "select * from ballots")).toHaveLength(0);
    expect(await as(U.admin, "select * from ballot_ratings")).toHaveLength(0);
    const [s] = await as<{ status: string; votes: number; needed: number; i_voted: boolean }>(U.ana, "select * from vote_status($1)", [match]);
    expect(s).toMatchObject({ status: "open", votes: 1, needed: 3, i_voted: true });
  });

  it("rechaza votos que rompen las reglas", async () => {
    const { match, ids } = await setup();
    const vote = (uid: string, mvp: string, ratings: string) => as(uid, "select cast_vote($1, $2, $3)", [match, mvp, ratings]);
    await expect(vote(U.ana, ids.ana, ratingsFor(ids, "ana"))).rejects.toThrow(/MVP/);
    await expect(vote(U.intruso, ids.ana, "{}")).rejects.toThrow(/jugaron/);
    await expect(vote(U.ana, ids.beto, JSON.stringify({ [ids.beto]: 7 }))).rejects.toThrow(/Falta/);
    await expect(vote(U.ana, ids.beto, ratingsFor(ids, "ana", 11))).rejects.toThrow(/1 a 10/);
    await expect(vote(U.ana, ids.beto, ratingsFor(ids, "ana", 6.5))).rejects.toThrow(/1 a 10/);
    await expect(vote(U.ana, ids.beto, JSON.stringify({ ...JSON.parse(ratingsFor(ids, "ana")), [ids.ana]: 10 }))).rejects.toThrow(/nota/);
    await vote(U.ana, ids.beto, ratingsFor(ids, "ana"));
    await expect(vote(U.ana, ids.beto, ratingsFor(ids, "ana"))).rejects.toThrow(/Ya votaste/);
  });

  it("no se puede votar después del cierre", async () => {
    const { match, ids } = await setup(-1);
    await expect(as(U.ana, "select cast_vote($1, $2, $3)", [match, ids.beto, ratingsFor(ids, "ana")])).rejects.toThrow(/cerró/);
  });

  it("al cerrar con quórum sale el MVP; sin quórum no hay resultados", async () => {
    const { match, ids } = await setup();
    await as(U.ana, "select cast_vote($1, $2, $3)", [match, ids.beto, ratingsFor(ids, "ana", 8)]);
    await as(U.caro, "select cast_vote($1, $2, $3)", [match, ids.beto, ratingsFor(ids, "caro", 6)]);
    // Cerramos la votación a mano (como superusuario) para simular que pasó el tiempo.
    await db.query("update matches set votes_close_at = now() - interval '1 minute' where id = $1", [match]);
    expect((await as<{ status: string }>(U.ana, "select * from vote_status($1)", [match]))[0].status).toBe("no_quorum");
    expect(await as(U.ana, "select * from match_results($1)", [match])).toHaveLength(0);

    await db.query("update matches set votes_close_at = now() + interval '1 hour' where id = $1", [match]);
    await as(U.admin, "select cast_vote($1, $2, $3)", [match, ids.ana, ratingsFor(ids, "admin", 7)]);
    await db.query("update matches set votes_close_at = now() - interval '1 minute' where id = $1", [match]);
    const res = await as<{ player_id: string; avg_rating: string; mvp_votes: number; is_mvp: boolean }>(U.caro, "select * from match_results($1)", [match]);
    const beto = res.find((r) => r.player_id === ids.beto)!;
    expect(beto).toMatchObject({ mvp_votes: 2, is_mvp: true });
    expect(Number(beto.avg_rating)).toBeCloseTo(7);
    expect(res.filter((r) => r.is_mvp)).toHaveLength(1);
    expect(await as(U.ana, "select * from club_mvps((select club_id from matches where id = $1))", [match])).toHaveLength(1);
  });
});

describe("ajustes", () => {
  it("el quórum es el 70% de todos los que jugaron y avisa cuántos no tienen cuenta", async () => {
    const { club, match, ids } = await setup();
    // Dos jugadores más, sin cuenta, que también jugaron.
    for (const n of ["Sin1", "Sin2", "Sin3", "Sin4"]) {
      const pid = await one(U.admin, "insert into players (club_id, name) values ($1, $2) returning id", [club, n]);
      await as(U.admin, "insert into match_players (match_id, player_id, team) values ($1, $2, 'A')", [match, pid]);
    }
    // 8 jugaron (4 sin cuenta) -> 70% de 8 = 5,6 -> 6.
    const [s] = await as<{ needed: number; no_account: number }>(U.ana, "select * from vote_status($1)", [match]);
    expect(s.needed).toBe(6);
    expect(s.no_account).toBe(4);
    // Con 10 jugadores, 7 votos.
    for (const n of ["Sin5", "Sin6"]) {
      const pid = await one(U.admin, "insert into players (club_id, name) values ($1, $2) returning id", [club, n]);
      await as(U.admin, "insert into match_players (match_id, player_id, team) values ($1, $2, 'B')", [match, pid]);
    }
    const [s10] = await as<{ needed: number }>(U.ana, "select * from vote_status($1)", [match]);
    expect(s10.needed).toBe(7);
  });

  it("el admin puede desvincular un jugador y otro miembro no", async () => {
    const { ids } = await setup();
    await expect(as(U.beto, "select unclaim_player($1)", [ids.ana])).rejects.toThrow(/admin/);
    await as(U.admin, "select unclaim_player($1)", [ids.ana]);
    expect(await one(U.admin, "select user_id from players where id = $1", [ids.ana])).toBeNull();
  });

  it("cada uno puede desvincularse a sí mismo", async () => {
    const { ids } = await setup();
    await as(U.beto, "select unclaim_player($1)", [ids.beto]);
    expect(await one(U.admin, "select user_id from players where id = $1", [ids.beto])).toBeNull();
  });

  it("club_ratings devuelve las notas promedio de partidos cerrados", async () => {
    const { club, match, ids } = await setup();
    for (const n of ["ana", "beto", "caro"] as const)
      await as(U[n], "select cast_vote($1, $2, $3)", [match, n === "ana" ? ids.beto : ids.ana, ratingsFor(ids, n, 8)]);
    expect(await as(U.ana, "select * from club_ratings($1)", [club])).toHaveLength(0); // todavía abierta
    await db.query("update matches set votes_close_at = now() - interval '1 minute' where id = $1", [match]);
    const rows = await as<{ player_id: string; avg_rating: string }>(U.ana, "select * from club_ratings($1)", [club]);
    expect(rows).toHaveLength(4);
    expect(Number(rows.find((r) => r.player_id === ids.admin)!.avg_rating)).toBe(8);
  });
});

describe("asistencia", () => {
  it("cada uno confirma solo por su jugador", async () => {
    const { match, ids } = await setup();
    await as(U.ana, "insert into attendance (match_id, player_id, status) values ($1, $2, 'yes')", [match, ids.ana]);
    await expect(as(U.ana, "insert into attendance (match_id, player_id, status) values ($1, $2, 'yes')", [match, ids.beto]))
      .rejects.toThrow(/row-level security/);
    expect(await as(U.beto, "select * from attendance")).toHaveLength(1);
  });
});

describe("invitados", () => {
  /** Suma invitados al partido del setup y devuelve sus ids. */
  async function addGuests(club: string, match: string, n: number) {
    const rows = await as<{ id: string }>(U.admin,
      "select id from players where club_id = $1 and is_guest order by name limit $2", [club, n]);
    for (const r of rows) await as(U.admin, "insert into match_players (match_id, player_id, team, goals) values ($1, $2, 'B', 1)", [match, r.id]);
    return rows.map((r) => r.id);
  }

  it("cada club tiene Invitado 1, 2 y 3, que nadie puede tocar ni reclamar", async () => {
    const { club, code } = await setup();
    const names = await as<{ name: string }>(U.ana, "select name from players where club_id = $1 and is_guest order by name", [club]);
    expect(names.map((r) => r.name)).toEqual(["Invitado 1", "Invitado 2", "Invitado 3"]);
    const g = await one(U.admin, "select id from players where club_id = $1 and name = 'Invitado 1'", [club]);
    expect(await as(U.admin, "update players set name = 'Pepe' where id = $1 returning id", [g])).toHaveLength(0);
    expect(await as(U.admin, "delete from players where id = $1 returning id", [g])).toHaveLength(0);
    await expect(as(U.admin, "insert into players (club_id, name, is_guest) values ($1, 'Invitado 4', true)", [club]))
      .rejects.toThrow(/row-level security/);
    await as(U.intruso, "select join_club($1)", [code]);
    await expect(as(U.intruso, "select claim_player($1, $2)", [club, g])).rejects.toThrow(/invitados/);
  });

  it("como máximo 3 invitados por partido (cada uno una sola vez)", async () => {
    const { club, match } = await setup();
    const [g1] = await addGuests(club, match, 3);
    await expect(as(U.admin, "insert into match_players (match_id, player_id, team) values ($1, $2, 'A')", [match, g1]))
      .rejects.toThrow(/duplicate|unique/);
  });

  it("los invitados no cuentan para el quórum, no se votan y no salen en los resultados", async () => {
    const { club, match, ids } = await setup();
    const guests = await addGuests(club, match, 3);
    // 4 del club + 3 invitados: el quórum es 70% de 4 = 3.
    const [s] = await as<{ needed: number; guests: number; no_account: number }>(U.ana, "select * from vote_status($1)", [match]);
    expect(s).toMatchObject({ needed: 3, guests: 3, no_account: 0 });
    // No se los puede votar como MVP ni ponerles nota.
    await expect(as(U.ana, "select cast_vote($1, $2, $3)", [match, guests[0], ratingsFor(ids, "ana")])).rejects.toThrow(/invitados/);
    const withGuest = JSON.stringify({ ...JSON.parse(ratingsFor(ids, "ana")), [guests[0]]: 9 });
    await expect(as(U.ana, "select cast_vote($1, $2, $3)", [match, ids.beto, withGuest])).rejects.toThrow(/invitado/);
    // Votan los 3 que hacen falta, sin notas para los invitados.
    for (const n of ["ana", "beto", "caro"] as const)
      await as(U[n], "select cast_vote($1, $2, $3)", [match, n === "ana" ? ids.beto : ids.ana, ratingsFor(ids, n)]);
    await db.query("update matches set votes_close_at = now() - interval '1 minute' where id = $1", [match]);
    const res = await as<{ player_id: string }>(U.ana, "select * from match_results($1)", [match]);
    expect(res).toHaveLength(4);
    expect(res.some((r) => guests.includes(r.player_id))).toBe(false);
  });
});
