// Cargar o editar un partido (solo admins).
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { deleteMatch, getClub, getMatch, saveMatch, type ClubDetail, type MatchInput } from "@/lib/data";
import { fmtDateTime, todayStr } from "@/lib/format";
import { errorText } from "@/lib/supabase";
import type { PlayerLine } from "@/logic/types";
import { Button, Chip, ErrorBox, Field, Loading, Row, Screen, Section, Segmented, Stepper, T } from "@/ui/kit";
import { colors, fonts, radius } from "@/ui/theme";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Cierre de votación: N días después del partido (o de hoy, si el partido ya pasó), a las 23:59. */
function closeAfterDays(matchDate: string, days: number): string {
  const base = DATE_RE.test(matchDate) && matchDate > todayStr() ? matchDate : todayStr();
  const [y, m, d] = base.split("-").map(Number);
  return new Date(y, m - 1, d + days, 23, 59).toISOString();
}

export default function EditarPartido() {
  const { clubId, matchId } = useLocalSearchParams<{ clubId: string; matchId?: string }>();
  const userId = useUserId();
  const nav = useNavigation();
  const [club, setClub] = useState<ClubDetail | null>(null);
  const [f, setF] = useState<MatchInput | null>(null);
  const [played, setPlayed] = useState(true);
  const [closeChoice, setCloseChoice] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [goalsOk, setGoalsOk] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    nav.setOptions({ title: matchId ? "Editar partido" : "Nuevo partido" });
    (async () => {
      try {
        if (!userId) return;
        const c = await getClub(String(clubId), userId);
        setClub(c);
        if (matchId) {
          const m = await getMatch(String(matchId));
          setF({
            clubId: m.clubId, date: m.date, kickoff: m.kickoff?.slice(0, 5) ?? null, venue: m.venue, format: m.format,
            teamAName: m.teamAName, teamBName: m.teamBName, scoreA: m.scoreA, scoreB: m.scoreB,
            votesCloseAt: m.votesCloseAt, teamA: m.teamA, teamB: m.teamB,
          });
          setPlayed(m.scoreA !== null);
        } else {
          setF({
            clubId: String(clubId), date: todayStr(), kickoff: null, venue: null, format: 5,
            teamAName: "Equipo A", teamBName: "Equipo B", scoreA: 0, scoreB: 0, votesCloseAt: "", teamA: [], teamB: [],
          });
        }
      } catch (e) { setErr(errorText(e)); }
    })();
  }, [clubId, matchId, userId, nav]);

  if (!club || !f) return err ? <Screen><ErrorBox message={err} /></Screen> : <Loading />;
  if (!club.isAdmin) return <Screen><ErrorBox message="Solo los administradores pueden cargar partidos." /></Screen>;

  const set = (patch: Partial<MatchInput>) => setF({ ...f, ...patch });
  const used = new Set([...f.teamA, ...f.teamB].map((l) => l.playerId));
  const name = (id: string) => [...club.players, ...club.guests].find((p) => p.id === id)?.name ?? "?";
  const freeGuests = club.guests.filter((g) => !used.has(g.id));

  function updateLine(team: "teamA" | "teamB", i: number, patch: Partial<PlayerLine> | null) {
    const arr = [...f![team]];
    if (patch === null) arr.splice(i, 1);
    else arr[i] = { ...arr[i], ...patch };
    set({ [team]: arr } as Partial<MatchInput>);
  }

  function validate(): string | null {
    if (!DATE_RE.test(f!.date)) return "La fecha tiene que tener el formato AAAA-MM-DD (ej: 2027-01-03).";
    if (f!.kickoff && !TIME_RE.test(f!.kickoff)) return "La hora tiene que tener el formato HH:MM (ej: 21:00).";
    if (!f!.teamAName.trim() || !f!.teamBName.trim()) return "Los dos equipos necesitan nombre.";
    if (played && (!f!.teamA.length || !f!.teamB.length)) return "Cada equipo necesita al menos un jugador.";
    if (!f!.votesCloseAt) return "Elegí cuándo cierra la votación.";
    if (played) {
      for (const [t, score, n] of [["teamA", f!.scoreA ?? 0, f!.teamAName], ["teamB", f!.scoreB ?? 0, f!.teamBName]] as const) {
        const g = f![t].reduce((x, l) => x + l.goals, 0), a = f![t].reduce((x, l) => x + l.assists, 0);
        if (g > score) return `${n}: cargaste ${g} goles de jugadores pero el marcador es ${score}.`;
        if (a > score) return `${n}: hay ${a} asistencias y solo ${score} goles.`;
      }
    }
    return null;
  }

  /** Goles del marcador que no se asignaron a ningún jugador (puede pasar: gol en contra, nadie se acuerda). */
  function unassigned(): string | null {
    if (!played) return null;
    const miss = ([["teamA", f!.scoreA ?? 0, f!.teamAName], ["teamB", f!.scoreB ?? 0, f!.teamBName]] as const)
      .map(([t, score, n]) => [n, score - f![t].reduce((x, l) => x + l.goals, 0)] as const)
      .filter(([, d]) => d > 0);
    if (!miss.length) return null;
    return miss.map(([n, d]) => `${n}: ${d} ${d === 1 ? "gol" : "goles"} sin asignar`).join(" · ") +
      ". Si es así (gol en contra, nadie se acuerda), tocá Guardar de nuevo.";
  }

  async function save() {
    const v = validate();
    if (v) { setErr(v); return; }
    const u = unassigned();
    if (u && !goalsOk) { setErr(u); setGoalsOk(true); return; }
    setBusy(true); setErr(null);
    try {
      const input: MatchInput = {
        ...f!, venue: f!.venue?.trim() || null, kickoff: f!.kickoff || null,
        scoreA: played ? f!.scoreA ?? 0 : null, scoreB: played ? f!.scoreB ?? 0 : null,
        teamA: f!.teamA.map((l) => (played ? l : { ...l, goals: 0, assists: 0 })),
        teamB: f!.teamB.map((l) => (played ? l : { ...l, goals: 0, assists: 0 })),
      };
      const id = await saveMatch(input, matchId ? String(matchId) : undefined);
      router.replace(`/partido/${id}`);
    } catch (e) { setErr(errorText(e)); setBusy(false); }
  }

  const teamPanel = (team: "teamA" | "teamB", title: string) => (
    <View style={st.panel}>
      <Text style={st.panelTitle}>{title || "Equipo"}</Text>
      {f[team].map((l, i) => (
        <View key={l.playerId} style={st.line}>
          <T style={{ flex: 1 }} numberOfLines={1}>
            {/* "Inv. 1" para que entre en el celular al lado de los botones de goles. */}
            {l.isGuest ? name(l.playerId).replace("Invitado", "Inv.") : name(l.playerId)}
          </T>
          {played && <Stepper label="G" value={l.goals} onChange={(v) => updateLine(team, i, { goals: v })} />}
          {played && <Stepper label="A" value={l.assists} onChange={(v) => updateLine(team, i, { assists: v })} />}
          <Pressable accessibilityLabel={`Quitar a ${name(l.playerId)}`} onPress={() => updateLine(team, i, null)} style={{ padding: 6 }}>
            <Text style={{ color: colors.muted, fontSize: 18 }}>✕</Text>
          </Pressable>
        </View>
      ))}
      <T muted style={{ fontSize: 13, marginTop: 8 }}>Tocá para sumar:</T>
      <Row style={{ flexWrap: "wrap", marginTop: 6 }}>
        {club.players.filter((p) => !used.has(p.id)).map((p) => (
          <Chip key={p.id} label={`+ ${p.name}`} onPress={() => set({ [team]: [...f[team], { playerId: p.id, goals: 0, assists: 0 }] } as Partial<MatchInput>)} />
        ))}
      </Row>
      {freeGuests.length > 0 && (
        <Row style={{ flexWrap: "wrap", marginTop: 6 }}>
          {/* Se suma siempre el invitado de número más bajo que esté libre. */}
          <Chip label={`+ ${freeGuests[0].name}`}
            onPress={() => set({ [team]: [...f[team], { playerId: freeGuests[0].id, goals: 0, assists: 0, isGuest: true }] } as Partial<MatchInput>)} />
        </Row>
      )}
    </View>
  );

  return (
    <Screen>
      <Row style={{ alignItems: "flex-start" }}>
        <View style={{ flex: 1 }}><Field label="Fecha (AAAA-MM-DD)" value={f.date} onChangeText={(t) => set({ date: t })} placeholder="2027-01-03" /></View>
        <View style={{ flex: 1 }}><Field label="Hora (opcional)" value={f.kickoff ?? ""} onChangeText={(t) => set({ kickoff: t })} placeholder="21:00" /></View>
      </Row>
      <Field label="Cancha (opcional)" value={f.venue ?? ""} onChangeText={(t) => set({ venue: t })} maxLength={60} />
      <T muted style={{ fontSize: 12, marginBottom: 6 }}>MODALIDAD</T>
      <Segmented value={f.format} onChange={(v) => set({ format: v })}
        options={[{ value: 5, label: "Fútbol 5" }, { value: 7, label: "Fútbol 7" }, { value: 8, label: "Fútbol 8" }]} />
      <View style={{ height: 12 }} />
      <Row style={{ alignItems: "flex-start" }}>
        <View style={{ flex: 1 }}><Field label="Equipo 1" value={f.teamAName} onChangeText={(t) => set({ teamAName: t })} maxLength={24} /></View>
        <View style={{ flex: 1 }}><Field label="Equipo 2" value={f.teamBName} onChangeText={(t) => set({ teamBName: t })} maxLength={24} /></View>
      </Row>

      <Segmented value={played ? "y" : "n"} onChange={(v) => setPlayed(v === "y")}
        options={[{ value: "y", label: "Ya se jugó" }, { value: "n", label: "Todavía no" }]} />

      {played && (
        <Row style={{ justifyContent: "center", marginTop: 14, gap: 16 }}>
          <Stepper value={f.scoreA ?? 0} onChange={(v) => set({ scoreA: v })} label={f.teamAName} />
          <Text style={{ color: colors.muted, fontFamily: fonts.display, fontSize: 24 }}>–</Text>
          <Stepper value={f.scoreB ?? 0} onChange={(v) => set({ scoreB: v })} label={f.teamBName} />
        </Row>
      )}

      <Section title="Jugadores">
        <T muted style={{ fontSize: 13, marginBottom: 8 }}>
          Si vino alguien de afuera, sumalo como invitado (hasta 3). Sus goles cuentan para el resultado, pero no vota, no se lo vota y no entra en la tabla.
        </T>
        {!played && <T muted style={{ fontSize: 14, marginBottom: 8 }}>Opcional si todavía no se armaron los equipos. Los jugadores confirman asistencia desde el partido.</T>}
        {teamPanel("teamA", f.teamAName)}
        {teamPanel("teamB", f.teamBName)}
      </Section>

      <Section title="Cierre de la votación">
        <T muted style={{ fontSize: 14, marginBottom: 8 }}>
          Obligatorio. Hasta ese momento los que jugaron pueden votar el MVP y las notas. Hace falta que vote el 70% de los jugadores del club que jugaron (los invitados no cuentan).
        </T>
        <Row style={{ flexWrap: "wrap" }}>
          {[1, 2, 3, 7].map((d) => (
            <Chip key={d} label={d === 1 ? "1 día" : `${d} días`} selected={closeChoice === d}
              onPress={() => { setCloseChoice(d); set({ votesCloseAt: closeAfterDays(f.date, d) }); }} />
          ))}
        </Row>
        {f.votesCloseAt ? <T style={{ marginTop: 8 }}>Cierra el {fmtDateTime(f.votesCloseAt)}</T> : null}
      </Section>

      <ErrorBox message={err} />
      <View style={{ height: 16 }} />
      <Button label="Guardar partido" onPress={save} loading={busy} />
      {matchId && (
        <Button
          label={confirmDelete ? "¿Seguro? Tocá de nuevo para borrar" : "Borrar partido"}
          variant="danger" style={{ marginTop: 12 }}
          onPress={async () => {
            if (!confirmDelete) { setConfirmDelete(true); return; }
            try { await deleteMatch(String(matchId)); router.replace(`/club/${clubId}`); } catch (e) { setErr(errorText(e)); }
          }}
        />
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  panel: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: 12, marginBottom: 12 },
  panelTitle: { fontFamily: fonts.display, fontSize: 20, color: colors.accent, textTransform: "uppercase", marginBottom: 6 },
  line: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: "#141200", flexWrap: "wrap" },
});
