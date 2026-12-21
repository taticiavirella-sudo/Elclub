// Lista de mis clubes + crear uno nuevo o unirme con un código.
import { router } from "expo-router";
import { useState } from "react";
import { useUserId } from "@/lib/auth";
import { createClub, getMyClubs, getMyName, joinClub, saveMyName } from "@/lib/data";
import { errorText, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { Button, Card, ErrorBox, Field, Loading, Screen, Section, Subtitle, T, Title } from "@/ui/kit";

export default function Clubes() {
  const userId = useUserId();
  const { data, error, loading, reload } = useLoad(async () => {
    if (!userId) return null;
    const [name, clubs] = await Promise.all([getMyName(userId), getMyClubs()]);
    return { name, clubs };
  }, [userId]);

  const [myName, setMyName] = useState("");
  const [clubName, setClubName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key); setFormError(null);
    try { await fn(); } catch (e) { setFormError(errorText(e)); } finally { setBusy(null); }
  }

  if (loading && !data) return <Loading />;
  if (!data) return <Screen><ErrorBox message={error} /></Screen>;

  // Primera vez: pedimos el nombre.
  if (!data.name) {
    return (
      <Screen>
        <Title>¿Cómo te llamás?</Title>
        <Subtitle>Es el nombre que van a ver tus amigos en la tabla.</Subtitle>
        <Field label="Tu nombre" value={myName} onChangeText={setMyName} maxLength={30} placeholder="Ej: Santi"
          onSubmitEditing={() => myName.trim() && run("name", async () => { await saveMyName(userId!, myName); await reload(); })} />
        <ErrorBox message={formError} />
        <Button label="Seguir" disabled={!myName.trim()} loading={busy === "name"}
          onPress={() => run("name", async () => { await saveMyName(userId!, myName); await reload(); })} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>Hola, {data.name}</Title>
      {data.clubs.length === 0 ? (
        <Subtitle>Todavía no estás en ningún club. Creá uno o unite con el código que te pasó un amigo.</Subtitle>
      ) : (
        data.clubs.map((c) => (
          <Card key={c.id} onPress={() => router.push(`/club/${c.id}`)}>
            <T bold style={{ fontSize: 20 }}>{c.name}</T>
            <T muted>Código: {c.invite_code}</T>
          </Card>
        ))
      )}

      <ErrorBox message={formError} />

      <Section title="Unirme a un club">
        <Field label="Código del club" value={code} onChangeText={(t) => setCode(t.toUpperCase())} autoCapitalize="characters"
          maxLength={6} placeholder="Ej: K7P2QX" />
        <Button label="Unirme" variant="ghost" disabled={code.trim().length !== 6} loading={busy === "join"}
          onPress={() => run("join", async () => { const id = await joinClub(code); router.push(`/club/${id}/club`); })} />
      </Section>

      <Section title="Crear un club">
        <Field label="Nombre del club" value={clubName} onChangeText={setClubName} maxLength={40} placeholder="Ej: Los del domingo" />
        <Button label="Crear club" disabled={!clubName.trim()} loading={busy === "create"}
          onPress={() => run("create", async () => { const id = await createClub(clubName, data.name!); router.push(`/club/${id}`); })} />
        <T muted style={{ marginTop: 8, fontSize: 14 }}>Vas a quedar como administrador: cargás los partidos y armás el plantel.</T>
      </Section>

      <Section title="Cuenta">
        <Button label="Cerrar sesión" variant="ghost" small onPress={() => supabase.auth.signOut()} />
      </Section>
    </Screen>
  );
}
