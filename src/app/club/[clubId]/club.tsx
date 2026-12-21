// Pestaña Club: invitar amigos, "este soy yo", plantel e importar datos del prototipo.
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Text, View } from "react-native";
import { useClub } from "@/lib/club";
import { addPlayer, claimPlayer, saveImport, unclaimPlayer } from "@/lib/data";
import { appLink, shareWhatsApp } from "@/lib/share";
import { errorText } from "@/lib/supabase";
import { importPrototype, type ProtoBackup } from "@/logic/importPrototype";
import { Button, Card, Chip, ErrorBox, Field, Loading, Row, Screen, Section, Subtitle, T } from "@/ui/kit";
import { colors, fonts } from "@/ui/theme";

export default function ClubTab() {
  const { detail, loading, error, reload } = useClub();
  const [newName, setNewName] = useState("");
  const [addName, setAddName] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [unlinking, setUnlinking] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (loading && !detail) return <Loading />;
  if (!detail) return <Screen><ErrorBox message={error} /></Screen>;
  const { club, isAdmin, players, myPlayerId } = detail;
  const unclaimed = players.filter((p) => !p.user_id);

  async function run(key: string, fn: () => Promise<string | void>) {
    setBusy(key); setErr(null); setMsg(null);
    try { const m = await fn(); if (m) setMsg(m); await reload(); }
    catch (e) { setErr(errorText(e)); }
    finally { setBusy(null); }
  }

  const invite = () => shareWhatsApp(
    `Sumate a "${club.name}" en El club para ver la tabla, las stats y votar el MVP de cada partido ⚽\n${appLink(`/unirse/${club.invite_code}`)}\nCódigo: ${club.invite_code}`,
  );

  async function doImport() {
    const res = await DocumentPicker.getDocumentAsync({ type: ["application/json", "*/*"], copyToCacheDirectory: true });
    if (res.canceled) return;
    const asset = res.assets[0];
    const text = Platform.OS === "web" && asset.file ? await asset.file.text() : await (await fetch(asset.uri)).text();
    let parsed: ProtoBackup;
    try { parsed = JSON.parse(text); } catch { throw new Error("El archivo no es un respaldo válido."); }
    const data = importPrototype(parsed);
    const r = await saveImport(club.id, data);
    return `Listo: ${r.matches} partidos y ${r.players} jugadores nuevos.` + (data.warnings.length ? `\n${data.warnings.join("\n")}` : "");
  }

  return (
    <Screen>
      <Section title="Invitar amigos">
        <Card>
          <T muted>Código del club</T>
          <Text style={{ fontFamily: fonts.display, fontSize: 44, color: colors.accent, letterSpacing: 6 }} selectable>{club.invite_code}</Text>
          <Button label="Invitar por WhatsApp" onPress={invite} />
        </Card>
      </Section>

      <ErrorBox message={err} />
      {msg ? <Card><T>{msg}</T></Card> : null}

      {!myPlayerId && (
        <Section title="¿Cuál sos vos?">
          <Subtitle>Elegí tu nombre en el plantel para que tus partidos y stats queden en tu perfil. Sin esto no podés votar.</Subtitle>
          <Row style={{ flexWrap: "wrap" }}>
            {unclaimed.map((p) => (
              <Chip key={p.id} label={p.name} selected={picked === p.id} disabled={busy !== null} onPress={() => setPicked(p.id)} />
            ))}
          </Row>
          {picked && (
            <Button label={`Sí, soy ${players.find((p) => p.id === picked)?.name}`} style={{ marginTop: 12 }} loading={busy === "claim"}
              onPress={() => run("claim", async () => {
                const name = players.find((p) => p.id === picked)?.name;
                await claimPlayer(club.id, picked); setPicked(null);
                return `Listo, sos ${name}. Si te equivocaste, podés desvincularte acá abajo en el plantel.`;
              })} />
          )}
          <View style={{ height: 12 }} />
          <Field label="No estoy en la lista: mi nombre" value={newName} onChangeText={setNewName} maxLength={30} />
          <Button label="Sumarme al plantel" variant="ghost" disabled={!newName.trim()} loading={busy === "claimNew"}
            onPress={() => run("claimNew", async () => { await claimPlayer(club.id, null, newName); setNewName(""); })} />
        </Section>
      )}

      <Section title={`Plantel · ${players.length}`}>
        {players.map((p) => (
          <Row key={p.id} style={{ justifyContent: "space-between", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>
            <T bold onPress={() => router.push({ pathname: "/jugador/[playerId]", params: { playerId: p.id, clubId: club.id } })}>
              {p.name}{p.id === myPlayerId ? " (vos)" : ""}
            </T>
            <Row gap={8}>
              <T muted style={{ fontSize: 13 }}>{p.user_id ? "Con cuenta" : "Sin cuenta: no vota"}</T>
              {p.user_id && (isAdmin || p.id === myPlayerId) && !(p.id === myPlayerId && isAdmin && players.filter((x) => x.user_id).length === 1) && (
                <Button small variant="danger" loading={busy === "unlink" + p.id}
                  label={unlinking === p.id ? "¿Seguro?" : p.id === myPlayerId ? "No soy yo" : "Desvincular"}
                  onPress={() => {
                    if (unlinking !== p.id) { setUnlinking(p.id); return; }
                    run("unlink" + p.id, async () => { await unclaimPlayer(p.id); setUnlinking(null); });
                  }} />
              )}
            </Row>
          </Row>
        ))}
        {isAdmin && (
          <View style={{ marginTop: 12 }}>
            <Field label="Agregar jugador" value={addName} onChangeText={setAddName} maxLength={30} placeholder="Nombre" />
            <Button label="Agregar" variant="ghost" small disabled={!addName.trim()} loading={busy === "add"}
              onPress={() => run("add", async () => { await addPlayer(club.id, addName); setAddName(""); })} />
          </View>
        )}
      </Section>

      {isAdmin && (
        <Section title="Traer datos del prototipo">
          <Subtitle>
            En el prototipo (La Chiquileague), entrá como admin y tocá “Descargar respaldo de datos”. Después subí ese archivo acá.
            Se importan los jugadores y los partidos semanales con su MVP. Hacelo una sola vez: si lo repetís, los partidos se duplican.
          </Subtitle>
          <Button label="Subir respaldo" variant="ghost" loading={busy === "import"} onPress={() => run("import", doImport)} />
        </Section>
      )}

      <Section title="Otros clubes">
        <Button label="Ver mis clubes" variant="ghost" small onPress={() => router.push("/clubes")} />
      </Section>
    </Screen>
  );
}
