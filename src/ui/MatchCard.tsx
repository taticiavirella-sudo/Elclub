// Tarjeta de un partido en la lista.
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import type { MatchFull } from "@/lib/data";
import { fmtDate } from "@/lib/format";
import { isPlayed } from "@/logic/types";
import { Card, Row } from "./kit";
import { colors, fonts, radius } from "./theme";

export function MatchCard({ m, playerName }: { m: MatchFull; playerName: (id: string) => string }) {
  const done = isPlayed(m);
  const votingOpen = done && new Date(m.votesCloseAt) > new Date();
  const wa = done && m.scoreA! > m.scoreB!, wb = done && m.scoreB! > m.scoreA!;
  const tag = !done ? "Por jugarse" : votingOpen ? "Votación abierta" : m.mvpIds.length ? `★ MVP ${m.mvpIds.map(playerName).join(" y ")}` : null;
  return (
    <Card onPress={() => router.push(`/partido/${m.id}`)} style={!done && { borderLeftColor: colors.muted }}>
      <Row style={{ justifyContent: "space-between", marginBottom: 8 }}>
        <Text style={st.date}>{fmtDate(m.date)}{m.kickoff ? ` · ${m.kickoff.slice(0, 5)}` : ""}</Text>
        {tag ? <Text style={[st.tag, (votingOpen || m.mvpIds.length > 0) && st.tagOn]} numberOfLines={1}>{tag}</Text> : null}
      </Row>
      <View style={st.score}>
        <Text style={[st.team, wa && st.win]} numberOfLines={2}>{m.teamAName}</Text>
        <View style={st.res}>
          {done ? (
            <Text style={st.resText}>
              <Text style={wa ? st.win : undefined}>{m.scoreA}</Text>
              <Text style={{ color: colors.muted }}> – </Text>
              <Text style={wb ? st.win : undefined}>{m.scoreB}</Text>
            </Text>
          ) : <Text style={[st.resText, { color: colors.muted }]}>vs</Text>}
        </View>
        <Text style={[st.team, { textAlign: "right" }, wb && st.win]} numberOfLines={2}>{m.teamBName}</Text>
      </View>
      {m.venue ? <Text style={st.venue}>📍 {m.venue}</Text> : null}
    </Card>
  );
}

const st = StyleSheet.create({
  date: { fontFamily: fonts.display, fontSize: 17, color: colors.accent, textTransform: "uppercase", letterSpacing: 0.5 },
  tag: { fontFamily: fonts.bodyBold, fontSize: 12, color: colors.muted, borderWidth: 1, borderColor: colors.muted, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 2, maxWidth: "60%" },
  tagOn: { color: colors.accent, borderColor: colors.accent },
  score: { flexDirection: "row", alignItems: "center", gap: 10 },
  team: { flex: 1, fontFamily: fonts.displayMedium, fontSize: 22, color: colors.text, textTransform: "uppercase" },
  win: { color: colors.accent },
  res: { backgroundColor: "#000", borderWidth: 1, borderColor: colors.lineStrong, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 2 },
  resText: { fontFamily: fonts.display, fontSize: 36, color: colors.text },
  venue: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, marginTop: 8 },
});
