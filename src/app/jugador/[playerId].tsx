// Perfil de un jugador dentro de un club: stats, rachas y forma reciente.
import { useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { getClub, getMatches, getRatings } from "@/lib/data";
import { dec, defaultYear, pct } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { computeTable, type Period } from "@/logic/stats";
import { resultsOf, streaks } from "@/logic/streaks";
import { Empty, ErrorBox, Kpi, Loading, Row, Screen, Section, Segmented, T } from "@/ui/kit";
import { colors, fonts } from "@/ui/theme";

export default function Jugador() {
  const { playerId, clubId } = useLocalSearchParams<{ playerId: string; clubId: string }>();
  const userId = useUserId();
  const nav = useNavigation();
  const thisYear = String(new Date().getFullYear());
  const [picked, setPeriod] = useState<string | null>(null);

  const { data, error, loading } = useLoad(async () => {
    if (!userId) return null;
    const [club, matches, ratings] = await Promise.all([getClub(String(clubId), userId), getMatches(String(clubId)), getRatings(String(clubId))]);
    return { club, matches, ratings };
  }, [clubId, userId]);

  const player = data?.club.players.find((p) => p.id === playerId);
  useEffect(() => { if (player) nav.setOptions({ title: player.name }); }, [player, nav]);

  const period = picked ?? defaultYear((data?.matches ?? []).map((m) => m.date));
  const view = useMemo(() => {
    if (!data) return null;
    const p: Period = period === "all" ? {} : { from: `${period}-01-01`, to: `${period}-12-31` };
    const inP = data.matches.filter((m) => (!p.from || m.date >= p.from) && (!p.to || m.date <= p.to));
    const table = computeTable(inP, {}, data.ratings);
    const ranked = [...table].sort((a, b) => b.points - a.points);
    const row = table.find((r) => r.playerId === playerId) ?? null;
    const results = resultsOf(String(playerId), inP);
    return { row, results, streak: streaks(results), rank: ranked.findIndex((r) => r.playerId === playerId) + 1, total: ranked.length };
  }, [data, period, playerId]);

  if (loading && !data) return <Loading />;
  if (!data || !player || !view) return <Screen><ErrorBox message={error ?? "No se encontró el jugador."} /></Screen>;
  const years = [...new Set([thisYear, ...data.matches.map((m) => m.date.slice(0, 4))])].sort();
  const { row, streak, results } = view;

  return (
    <Screen>
      <Segmented value={period} onChange={setPeriod} options={[...years.map((y) => ({ value: y, label: y })), { value: "all", label: "Histórico" }]} />
      {!row ? (
        <View style={{ marginTop: 16 }}><Empty title="Sin partidos">No jugó partidos en este período.</Empty></View>
      ) : (
        <>
          <T muted style={{ marginTop: 12 }}>Puesto {view.rank} de {view.total} en puntos</T>
          <Row style={{ flexWrap: "wrap", marginTop: 12 }}>
            <Kpi value={row.played} label="PJ" />
            <Kpi value={row.points} label="Puntos" />
            <Kpi value={pct(row.effectiveness)} label="Efect." />
          </Row>
          <Row style={{ flexWrap: "wrap", marginTop: 8 }}>
            <Kpi value={row.won} label="Ganados" />
            <Kpi value={row.drawn} label="Empates" />
            <Kpi value={row.lost} label="Perdidos" />
          </Row>
          <Row style={{ flexWrap: "wrap", marginTop: 8 }}>
            <Kpi value={row.goals} label="Goles" />
            <Kpi value={row.assists} label="Asist." />
            <Kpi value={row.mvps} label="MVP" />
            <Kpi value={row.avgRating === null ? "–" : row.avgRating.toFixed(1).replace(".", ",")} label="Nota" />
          </Row>
          <Row style={{ flexWrap: "wrap", marginTop: 8 }}>
            <Kpi value={dec(row.goalsPerMatch)} label="GxP" />
            <Kpi value={dec(row.goalsPlusAssistsPerMatch)} label="G+AxP" />
            <Kpi value={row.goalsPlusAssists} label="G+A" />
          </Row>
          {row.effectiveness === null && (
            <T muted style={{ fontSize: 13, marginTop: 8 }}>La efectividad aparece cuando jugás al menos el 51% de los partidos del período.</T>
          )}

          <Section title="Forma reciente">
            <Row>
              {results.slice(-6).map((r, i) => (
                <View key={i} style={[st.fm, r === "W" ? st.fmW : r === "D" ? st.fmD : st.fmL]}>
                  <Text style={[st.fmText, r === "W" && { color: "#000" }, r === "L" && { color: colors.loss }]}>{{ W: "G", D: "E", L: "P" }[r]}</Text>
                </View>
              ))}
            </Row>
          </Section>

          <Section title="Rachas">
            <T>Victorias seguidas ahora: <T bold style={{ color: colors.accent }}>{streak.currentWins}</T></T>
            <T>Mejor racha de victorias: <T bold style={{ color: colors.accent }}>{streak.bestWins}</T></T>
            <T>Partidos sin perder ahora: <T bold style={{ color: colors.accent }}>{streak.currentUnbeaten}</T></T>
            <T>Mejor racha sin perder: <T bold style={{ color: colors.accent }}>{streak.bestUnbeaten}</T></T>
          </Section>
        </>
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  fm: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  fmW: { backgroundColor: colors.accent },
  fmD: { borderWidth: 1, borderColor: colors.muted },
  fmL: { borderWidth: 1, borderColor: "#6a2e1c" },
  fmText: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
});
