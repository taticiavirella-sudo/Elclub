// Link de invitación: elclub.app/unirse/K7P2QX. Lo que se comparte por WhatsApp.
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { joinClub } from "@/lib/data";
import { errorText } from "@/lib/supabase";
import { Button, ErrorBox, Loading, Screen, Subtitle, Title } from "@/ui/kit";

export default function Unirse() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { session, loading } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading) return <Loading />;
  if (!session) return <Redirect href={{ pathname: "/login", params: { next: `/unirse/${code}` } }} />;

  return (
    <Screen>
      <Title>Te invitaron a un club</Title>
      <Subtitle>Código: {String(code).toUpperCase()}</Subtitle>
      <ErrorBox message={error} />
      <Button label="Unirme" loading={busy} onPress={async () => {
        setBusy(true); setError(null);
        try { const id = await joinClub(String(code)); router.replace(`/club/${id}/club`); }
        catch (e) { setError(errorText(e)); setBusy(false); }
      }} />
    </Screen>
  );
}
