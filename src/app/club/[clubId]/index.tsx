// Pestaña Partidos: próximos y jugados, agrupados por mes.
import { router } from "expo-router";
import { Text } from "react-native";
import { useClub } from "@/lib/club";
import { defaultYear, monthLabel } from "@/lib/format";
import { isPlayed } from "@/logic/types";
import { MatchCard } from "@/ui/MatchCard";
import { Button, Card, Empty, ErrorBox, Kpi, Loading, Row, Screen, Section, T } from "@/ui/kit";
import { colors, fonts } from "@/ui/theme";

export default function Partidos() {
  const { detail, matches, loading, error, playerName } = useClub();
  if (loading && !detail) return <Loading />;
  if (!detail) return <Screen><ErrorBox message={error} /></Screen>;

  const upcoming = matches.filter((m) => !isPlayed(m)).sort((a, b) => a.date.localeCompare(b.date));
  const played = matches.filter(isPlayed);
  const year = defaultYear(played.map((m) => m.date));
  const thisYear = played.filter((m) => m.date.startsWith(year));
  const goals = thisYear.reduce((n, m) => n + m.scoreA! + m.scoreB!, 0);

  let lastMonth = "";
  return (
    <Screen>
      <ErrorBox message={error} />
      <Row style={{ marginBottom: 8 }}>
        <Kpi value={thisYear.length} label={`Partidos ${year}`} />
        <Kpi value={goals} label="Goles" />
        <Kpi value={detail.players.length} label="Jugadores" />
      </Row>

      {!detail.myPlayerId && (
        <Card onPress={() => router.push(`/club/${detail.club.id}/club`)} style={{ marginTop: 8, borderLeftColor: colors.danger }}>
          <T bold>Falta un paso: elegí cuál sos en el plantel</T>
          <T muted style={{ fontSize: 14 }}>Sin eso no podés votar ni confirmar asistencia. Tocá acá.</T>
        </Card>
      )}

      {detail.isAdmin && (
        <Button label="+ Nuevo partido" style={{ marginTop: 8 }}
          onPress={() => router.push({ pathname: "/partido/editar", params: { clubId: detail.club.id } })} />
      )}

      {upcoming.length > 0 && (
        <Section title="Próximos">
          {upcoming.map((m) => <MatchCard key={m.id} m={m} playerName={playerName} />)}
        </Section>
      )}

      <Section title="Jugados">
        {played.length === 0 ? (
          <Empty title="Sin partidos">
            {detail.isAdmin ? "Cargá el primero con “+ Nuevo partido”." : "Todavía no se cargó ningún partido."}
          </Empty>
        ) : played.map((m) => {
          const ml = monthLabel(m.date);
          const header = ml !== lastMonth ? (lastMonth = ml) : null;
          return (
            <MatchBlock key={m.id} header={header}>
              <MatchCard m={m} playerName={playerName} />
            </MatchBlock>
          );
        })}
      </Section>
    </Screen>
  );
}

function MatchBlock({ header, children }: { header: string | null; children: React.ReactNode }) {
  return (
    <>
      {header ? <Text style={{ fontFamily: fonts.bodyBold, color: colors.muted, letterSpacing: 3, textTransform: "uppercase", fontSize: 13, marginVertical: 8 }}>{header}</Text> : null}
      {children}
    </>
  );
}
