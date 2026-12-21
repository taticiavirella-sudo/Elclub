// Detalle de un partido: resultado, asistencia (si no se jugó) y votación (si ya se jugó).
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useUserId } from "@/lib/auth";
import {
  castVote, getAttendance, getClub, getMatch, getResults, getVoteStatus, setAttendance, type AttendanceStatus,
} from "@/lib/data";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { appLink, shareWhatsApp } from "@/lib/share";
import { errorText } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { isPlayed } from "@/logic/types";
import { playersOf } from "@/logic/voting";
import { Button, Card, Chip, ErrorBox, Loading, Row, Screen, Section, Segmented, T } from "@/ui/kit";
import { colors, fonts, radius } from "@/ui/theme";

const ATT_LABEL: Record<AttendanceStatus, string> = { yes: "Voy", maybe: "Tal vez", no: "No voy" };

export default function PartidoDetalle() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const userId = useUserId();
  const { data, error, loading, reload } = useLoad(async () => {
    if (!userId) return null;
    const match = await getMatch(String(matchId));
    const club = await getClub(match.clubId, userId);
    const done = isPlayed(match);
    const [vote, results, attendance] = await Promise.all([
      done ? getVoteStatus(match.id) : null,
      done ? getResults(match.id) : [],
      done ? [] : getAttendance(match.id),
    ]);
    return { match, club, vote, results, attendance };
  }, [matchId, userId]);

  if (loading && !data) return <Loading />;
  if (!data) return <Screen><ErrorBox message={error} /></Screen>;
  const { match: m, club, vote, results, attendance } = data;
  const name = (id: string) => [...club.players, ...club.guests].find((p) => p.id === id)?.name ?? "?";
  const done = isPlayed(m);
  const wa = done && m.scoreA! > m.scoreB!, wb = done && m.scoreB! > m.scoreA!;
  const clubPlayers = playersOf(m); // sin invitados: son los que votan y cuentan para el quórum
  const iPlayed = !!club.myPlayerId && [...m.teamA, ...m.teamB].some((l) => l.playerId === club.myPlayerId);

  return (
    <Screen>
      <Text style={st.date}>{fmtDate(m.date)}{m.kickoff ? ` · ${m.kickoff.slice(0, 5)}` : ""} · Fútbol {m.format}</Text>
      {m.venue ? <T muted style={{ fontSize: 14 }}>📍 {m.venue}</T> : null}
      <View style={st.score}>
        <Text style={[st.team, wa && st.win]}>{m.teamAName}</Text>
        <Text style={st.res}>{done ? `${m.scoreA} – ${m.scoreB}` : "vs"}</Text>
        <Text style={[st.team, { textAlign: "right" }, wb && st.win]}>{m.teamBName}</Text>
      </View>
      <View style={st.rosters}>
        {[m.teamA, m.teamB].map((lines, k) => (
          <View key={k} style={{ flex: 1 }}>
            {lines.map((l) => (
              <Row key={l.playerId} style={st.rosterLine}>
                <T numberOfLines={1} style={{ flex: 1, fontSize: 15 }}>
                  {name(l.playerId)}{m.mvpIds.includes(l.playerId) ? " ★" : ""}
                  {l.isGuest ? <Text style={{ color: colors.muted, fontSize: 12 }}>  · invitado</Text> : null}
                </T>
                <Text style={st.stat}>{[l.goals ? `${l.goals} G` : "", l.assists ? `${l.assists} A` : ""].filter(Boolean).join(" · ")}</Text>
              </Row>
            ))}
          </View>
        ))}
      </View>

      {club.isAdmin && (
        <Button label="Editar partido" variant="ghost" small style={{ alignSelf: "flex-start", marginTop: 8 }}
          onPress={() => router.push({ pathname: "/partido/editar", params: { clubId: m.clubId, matchId: m.id } })} />
      )}

      {!done && (
        <Attendance
          matchId={m.id} myPlayerId={club.myPlayerId} attendance={attendance} name={name} onChange={reload}
          shareText={() => {
            const by = (s: AttendanceStatus) => attendance.filter((a) => a.status === s).map((a) => name(a.player_id));
            return `⚽ ${fmtDate(m.date)}${m.kickoff ? ` ${m.kickoff.slice(0, 5)}` : ""}${m.venue ? ` en ${m.venue}` : ""}\n` +
              `Van (${by("yes").length}): ${by("yes").join(", ") || "nadie todavía"}\n` +
              (by("maybe").length ? `Tal vez: ${by("maybe").join(", ")}\n` : "") +
              `Confirmá acá: ${appLink(`/partido/${m.id}`)}`;
          }}
        />
      )}

      {done && vote && (
        <Section title="Votación">
          {vote.status === "open" && (
            <>
              <T muted style={{ fontSize: 14 }}>
                Cierra el {fmtDateTime(m.votesCloseAt)}. Votaron {vote.votes} de {clubPlayers.length};
                hacen falta {vote.needed} para que valga (70% de los jugadores del club que jugaron
                {vote.guests > 0 ? `; ${vote.guests === 1 ? "el invitado no cuenta" : `los ${vote.guests} invitados no cuentan`}` : ""}).
                Los resultados se ven cuando cierra.
              </T>
              {vote.no_account > 0 && (
                <Card style={{ marginTop: 12, borderLeftColor: colors.danger }}>
                  <T bold>{vote.no_account === 1 ? "1 jugador de este partido no tiene cuenta" : `${vote.no_account} jugadores de este partido no tienen cuenta`}</T>
                  <T muted style={{ fontSize: 14 }}>
                    No pueden votar, pero cuentan para el quórum.
                    {clubPlayers.length - vote.no_account < vote.needed
                      ? " Así como está, no se llega a los votos necesarios: invitalos al club por WhatsApp y que elijan su nombre en el plantel."
                      : " Invitalos al club para que puedan votar."}
                  </T>
                </Card>
              )}
              {vote.i_voted ? (
                <Card style={{ marginTop: 12 }}><T>✔ Ya votaste. Tu voto es anónimo.</T></Card>
              ) : iPlayed ? (
                <VoteForm
                  players={clubPlayers.filter((p) => p !== club.myPlayerId)}
                  name={name}
                  onSubmit={async (mvp, ratings) => { await castVote(m.id, mvp, ratings); await reload(); }}
                />
              ) : (
                <T muted style={{ marginTop: 12 }}>
                  {club.myPlayerId ? "Solo votan los que jugaron este partido." : "Para votar, primero elegí cuál sos vos en la pestaña Club."}
                </T>
              )}
            </>
          )}
          {vote.status === "no_quorum" && (
            <Card><T>La votación cerró con {vote.votes} votos y hacían falta {vote.needed}. Este partido queda sin MVP ni notas.</T></Card>
          )}
          {vote.status === "done" && (
            <View>
              {[...results].sort((a, b) => Number(b.is_mvp) - Number(a.is_mvp) || b.avg_rating - a.avg_rating).map((r) => (
                <Row key={r.player_id} style={[st.resultRow, r.is_mvp && st.mvpRow]}>
                  <T bold style={[{ flex: 1 }, r.is_mvp && { color: "#000" }]}>{r.is_mvp ? "★ " : ""}{name(r.player_id)}</T>
                  <T style={r.is_mvp ? { color: "#000" } : { color: colors.muted, fontSize: 13 }}>{r.mvp_votes} {r.mvp_votes === 1 ? "voto" : "votos"} MVP</T>
                  <Text style={[st.rating, r.is_mvp && { color: "#000" }]}>{r.avg_rating.toFixed(1).replace(".", ",")}</Text>
                </Row>
              ))}
              <T muted style={{ fontSize: 13, marginTop: 6 }}>{vote.votes} votos. Nota promedio de 1 a 10.</T>
            </View>
          )}
        </Section>
      )}
    </Screen>
  );
}

function Attendance({ matchId, myPlayerId, attendance, name, onChange, shareText }: {
  matchId: string; myPlayerId: string | null; attendance: { player_id: string; status: AttendanceStatus }[];
  name: (id: string) => string; onChange: () => Promise<void>; shareText: () => string;
}) {
  const [err, setErr] = useState<string | null>(null);
  const mine = attendance.find((a) => a.player_id === myPlayerId)?.status;
  return (
    <Section title="¿Quiénes van?">
      {myPlayerId ? (
        <Segmented<AttendanceStatus | "">
          value={mine ?? ""}
          onChange={async (v) => {
            if (!v) return;
            try { setErr(null); await setAttendance(matchId, myPlayerId, v); await onChange(); } catch (e) { setErr(errorText(e)); }
          }}
          options={(["yes", "maybe", "no"] as const).map((v) => ({ value: v, label: ATT_LABEL[v] }))}
        />
      ) : <T muted>Para confirmar, primero elegí cuál sos vos en la pestaña Club.</T>}
      <ErrorBox message={err} />
      {(["yes", "maybe", "no"] as const).map((s) => {
        const list = attendance.filter((a) => a.status === s);
        if (!list.length) return null;
        return <T key={s} style={{ marginTop: 8 }}><T bold>{ATT_LABEL[s]} ({list.length}): </T>{list.map((a) => name(a.player_id)).join(", ")}</T>;
      })}
      <Button label="Mandar al grupo de WhatsApp" variant="ghost" small style={{ marginTop: 12, alignSelf: "flex-start" }}
        onPress={() => shareWhatsApp(shareText())} />
    </Section>
  );
}

function VoteForm({ players, name, onSubmit }: {
  players: string[]; name: (id: string) => string; onSubmit: (mvp: string, ratings: Record<string, number>) => Promise<void>;
}) {
  const [mvp, setMvp] = useState<string | null>(null);
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const missing = players.filter((p) => ratings[p] === undefined).length;

  return (
    <View style={{ marginTop: 12 }}>
      <T bold>¿Quién fue el MVP?</T>
      <Row style={{ flexWrap: "wrap", marginTop: 8 }}>
        {players.map((p) => <Chip key={p} label={name(p)} selected={mvp === p} onPress={() => setMvp(p)} />)}
      </Row>
      <T bold style={{ marginTop: 16 }}>Nota de cada uno (1 a 10)</T>
      {players.map((p) => (
        <View key={p} style={{ marginTop: 10 }}>
          <T>{name(p)}</T>
          <View style={st.ratingRow}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <Pressable key={n} accessibilityLabel={`${name(p)}: ${n}`} accessibilityState={{ selected: ratings[p] === n }}
                onPress={() => setRatings({ ...ratings, [p]: n })}
                style={[st.ratingBtn, ratings[p] === n && st.ratingOn]}>
                <Text style={[st.ratingText, ratings[p] === n && { color: "#000" }]}>{n}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
      <ErrorBox message={err} />
      <Button
        label={!mvp ? "Elegí el MVP" : missing ? `Faltan ${missing} notas` : "Enviar voto"}
        disabled={!mvp || missing > 0} loading={busy} style={{ marginTop: 16 }}
        onPress={async () => {
          setBusy(true); setErr(null);
          try { await onSubmit(mvp!, ratings); } catch (e) { setErr(errorText(e)); setBusy(false); }
        }}
      />
      <T muted style={{ fontSize: 13, marginTop: 6 }}>El voto es anónimo y no se puede cambiar después de enviarlo.</T>
    </View>
  );
}

const st = StyleSheet.create({
  date: { fontFamily: fonts.display, fontSize: 20, color: colors.accent, textTransform: "uppercase" },
  score: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 16 },
  team: { flex: 1, fontFamily: fonts.displayMedium, fontSize: 24, color: colors.text, textTransform: "uppercase" },
  win: { color: colors.accent },
  res: { fontFamily: fonts.display, fontSize: 44, color: colors.text, borderWidth: 1, borderColor: colors.lineStrong, borderRadius: radius.md, paddingHorizontal: 14 },
  rosters: { flexDirection: "row", gap: 16 },
  rosterLine: { paddingVertical: 4, borderTopWidth: 1, borderTopColor: "#141200" },
  stat: { fontFamily: fonts.bodyBold, fontSize: 13, color: colors.accent },
  resultRow: { paddingVertical: 10, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: colors.line, gap: 12 },
  mvpRow: { backgroundColor: colors.accent, borderRadius: radius.md },
  rating: { fontFamily: fonts.display, fontSize: 24, color: colors.accent, minWidth: 40, textAlign: "right" },
  ratingRow: { flexDirection: "row", gap: 4, marginTop: 4, flexWrap: "wrap" },
  ratingBtn: { width: 32, height: 34, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.lineStrong, alignItems: "center", justifyContent: "center", backgroundColor: "#0b0b02" },
  ratingOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  ratingText: { fontFamily: fonts.bodyBold, color: colors.text, fontSize: 15 },
});
