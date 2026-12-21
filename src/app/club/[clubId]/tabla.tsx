// Pestaña Tabla: la tabla anual, filtrable por período y ordenable por columna.
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useClub } from "@/lib/club";
import { dec, defaultYear, pct, todayStr } from "@/lib/format";
import { computeTable, minMatchesForEffectiveness, sortTable, type Period, type SortKey, type TableRow } from "@/logic/stats";
import { isPlayed } from "@/logic/types";
import { Empty, ErrorBox, Loading, Screen, Segmented, T } from "@/ui/kit";
import { colors, fonts } from "@/ui/theme";

const COLS: { key: SortKey; label: string; fmt?: (r: TableRow) => string; w?: number }[] = [
  { key: "played", label: "PJ" },
  { key: "won", label: "G" },
  { key: "drawn", label: "E" },
  { key: "lost", label: "P" },
  { key: "effectiveness", label: "Efect.", fmt: (r) => pct(r.effectiveness), w: 64 },
  { key: "goals", label: "Goles", w: 56 },
  { key: "assists", label: "Asist.", w: 56 },
  { key: "goalsPlusAssists", label: "G+A", w: 52 },
  { key: "goalsPerMatch", label: "GxP", fmt: (r) => dec(r.goalsPerMatch), w: 56 },
  { key: "goalsPlusAssistsPerMatch", label: "G+AxP", fmt: (r) => dec(r.goalsPlusAssistsPerMatch), w: 64 },
  { key: "mvps", label: "MVP" },
  { key: "avgRating", label: "Nota", fmt: (r) => (r.avgRating === null ? "–" : r.avgRating.toFixed(1).replace(".", ",")), w: 52 },
  { key: "points", label: "Pts", w: 52 },
];
const ROW_H = 46;

type PeriodKey = string; // "2027", "all", "month"

function periodFor(k: PeriodKey): Period {
  if (k === "all") return {};
  if (k === "month") return { from: todayStr().slice(0, 8) + "01" };
  return { from: `${k}-01-01`, to: `${k}-12-31` };
}

export default function Tabla() {
  const { detail, matches, ratings, loading, error, playerName } = useClub();
  const thisYear = String(new Date().getFullYear());
  const [picked, setPeriod] = useState<PeriodKey | null>(null);
  const period = picked ?? defaultYear(matches.filter(isPlayed).map((m) => m.date));
  const [sortKey, setSortKey] = useState<SortKey>("points");
  const [dir, setDir] = useState<"asc" | "desc">("desc");

  const years = useMemo(() => {
    const ys = new Set([thisYear, ...matches.map((m) => m.date.slice(0, 4))]);
    return [...ys].sort();
  }, [matches, thisYear]);

  const p = periodFor(period);
  const rows = useMemo(() => sortTable(computeTable(matches, p, ratings), sortKey, dir), [matches, ratings, period, sortKey, dir]); // eslint-disable-line react-hooks/exhaustive-deps
  const totalPlayed = matches.filter((m) => isPlayed(m) && (!p.from || m.date >= p.from) && (!p.to || m.date <= p.to)).length;

  if (loading && !detail) return <Loading />;
  if (!detail) return <Screen><ErrorBox message={error} /></Screen>;

  const onSort = (k: SortKey) => {
    if (k === sortKey) setDir(dir === "desc" ? "asc" : "desc");
    else { setSortKey(k); setDir("desc"); }
  };

  return (
    <Screen wide>
      <Segmented
        value={period}
        onChange={setPeriod}
        options={[...years.map((y) => ({ value: y, label: y })), { value: "month", label: "Este mes" }, { value: "all", label: "Histórico" }]}
      />
      <View style={{ height: 14 }} />
      {rows.length === 0 ? (
        <Empty title="Sin datos">No hay partidos jugados en este período.</Empty>
      ) : (
        <View style={st.table}>
          {/* Columna fija: posición y nombre */}
          <View style={st.fixed}>
            <View style={[st.cell, st.head, { width: 34 }]}><Text style={st.headText}>#</Text></View>
            {rows.map((r, i) => (
              <View key={r.playerId} style={[st.cell, { width: 34 }, i % 2 === 1 && st.alt, i < 3 && st.podium]}>
                <Text style={[st.num, i < 3 && { color: "#000", fontFamily: fonts.display }]}>{i + 1}</Text>
              </View>
            ))}
          </View>
          <View style={st.fixed}>
            <View style={[st.cell, st.head, st.nameCell]}><Text style={[st.headText, { textAlign: "left" }]}>Jugador</Text></View>
            {rows.map((r, i) => (
              <Pressable key={r.playerId} accessibilityRole="link"
                onPress={() => router.push({ pathname: "/jugador/[playerId]", params: { playerId: r.playerId, clubId: detail.club.id } })}
                style={[st.cell, st.nameCell, i % 2 === 1 && st.alt]}>
                <Text style={[st.name, i < 3 && { color: colors.accent }]} numberOfLines={1}>{playerName(r.playerId)}</Text>
              </Pressable>
            ))}
          </View>
          {/* Resto de columnas: se desliza hacia los costados */}
          <ScrollView horizontal showsHorizontalScrollIndicator>
            <View>
              <View style={{ flexDirection: "row" }}>
                {COLS.map((c) => {
                  const on = c.key === sortKey;
                  return (
                    <Pressable key={c.key} accessibilityRole="button" accessibilityLabel={`Ordenar por ${c.label}`} onPress={() => onSort(c.key)}
                      style={[st.cell, st.head, { width: c.w ?? 44 }, on && st.headOn, c.key === "points" && !on && st.ptsHead]}>
                      <Text style={[st.headText, (on || c.key === "points") && { color: "#000" }]}>{c.label}{on ? (dir === "desc" ? "▼" : "▲") : ""}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {rows.map((r, i) => (
                <View key={r.playerId} style={{ flexDirection: "row" }}>
                  {COLS.map((c) => {
                    const v = c.fmt ? c.fmt(r) : String(r[c.key]);
                    const on = c.key === sortKey;
                    return (
                      <View key={c.key} style={[st.cell, { width: c.w ?? 44 }, i % 2 === 1 && st.alt, on && st.cellOn, c.key === "points" && st.ptsCell]}>
                        <Text style={[st.num, v === "–" && { color: colors.faint }, on && { color: colors.accent }, c.key === "points" && { color: "#000", fontFamily: fonts.display, fontSize: 18 }]}>{v}</Text>
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      )}
      <T muted style={{ fontSize: 13, marginTop: 12 }}>
        Tocá una columna para ordenar; otra vez para invertir. Puntos: 3 por ganar, 1 por empatar.
        Efectividad = puntos obtenidos ÷ puntos posibles; aparece desde {minMatchesForEffectiveness(totalPlayed)}{" "}
        {minMatchesForEffectiveness(totalPlayed) === 1 ? "partido jugado" : "partidos jugados"} (51% de los {totalPlayed} del período).
        Nota = promedio de las notas de la votación. Tocá un nombre para ver su perfil.
      </T>
    </Screen>
  );
}

const st = StyleSheet.create({
  table: { flexDirection: "row", alignSelf: "flex-start", maxWidth: "100%", borderWidth: 1, borderColor: colors.accentDim, borderRadius: 14, overflow: "hidden", backgroundColor: "#000" },
  fixed: { backgroundColor: "#000", zIndex: 2 },
  cell: { height: ROW_H, alignItems: "center", justifyContent: "center", borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 4 },
  head: { borderBottomWidth: 2, borderBottomColor: colors.accent },
  headOn: { backgroundColor: colors.accent },
  ptsHead: { backgroundColor: colors.accent },
  headText: { fontFamily: fonts.display, fontSize: 14, color: colors.accent, textTransform: "uppercase", textAlign: "center" },
  nameCell: { width: 120, alignItems: "flex-start", paddingLeft: 8 },
  name: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.text },
  num: { fontFamily: fonts.body, fontSize: 16, color: colors.text, fontVariant: ["tabular-nums"] },
  alt: { backgroundColor: "#070700" },
  podium: { backgroundColor: colors.accent },
  cellOn: { backgroundColor: "rgba(244,232,26,0.08)" },
  ptsCell: { backgroundColor: colors.accent },
});
