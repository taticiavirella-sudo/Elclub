// Ingreso con email: te llega un código de 6 números y lo escribís acá.
// Sin contraseñas que olvidar.
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { useAuth } from "@/lib/auth";
import { configProblem, supabase, errorText } from "@/lib/supabase";
import { Button, ErrorBox, Field, Screen, Subtitle, Title } from "@/ui/kit";
import { colors, fonts } from "@/ui/theme";

export default function Login() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const { session } = useAuth();
  const validEmail = /^\S+@\S+\.\S+$/.test(email.trim());

  // Si ya hay sesión (por ejemplo, entró tocando el link del email), adentro.
  if (session) return <Redirect href={(next as never) || "/clubes"} />;

  async function sendCode() {
    setBusy(true); setError(null); setInfo(null);
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase() });
    setBusy(false);
    if (error) setError(errorText(error));
    else { if (sent) setInfo("Te mandamos un código nuevo. El anterior ya no sirve."); setSent(true); }
  }

  async function verify() {
    setBusy(true); setError(null);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "email" });
    setBusy(false);
    if (error) {
      const expired = /expired|invalid/i.test(error.message);
      setError(expired
        ? "El código no es correcto o ya venció. Usá el del último email que te llegó (cada vez que pedís uno, el anterior deja de servir) o pedí uno nuevo."
        : errorText(error));
      // El error original de Supabase, para diagnosticar.
      console.warn("verifyOtp:", error.status, error.code, error.message);
    }
    else router.replace((next as never) || "/clubes");
  }

  return (
    <Screen>
      <View style={{ flex: 1, justifyContent: "center", paddingVertical: 40 }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 64, color: colors.accent, textAlign: "center", textTransform: "uppercase", lineHeight: 64 }}>
          El club
        </Text>
        <Text style={{ fontFamily: fonts.bodyBold, color: colors.muted, textAlign: "center", letterSpacing: 4, marginBottom: 40, textTransform: "uppercase", fontSize: 13 }}>
          Se terminó el debate
        </Text>

        {configProblem && <ErrorBox message={`La app está mal configurada: ${configProblem}`} />}

        {!sent ? (
          <>
            <Title>Entrar</Title>
            <Subtitle>Poné tu email y te mandamos un código para entrar. No hace falta contraseña.</Subtitle>
            <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email"
              keyboardType="email-address" placeholder="vos@ejemplo.com" onSubmitEditing={() => validEmail && sendCode()} />
            <ErrorBox message={error} />
            <Button label="Mandame el código" onPress={sendCode} disabled={!validEmail || !!configProblem} loading={busy} />
          </>
        ) : (
          <>
            <Title>Revisá tu email</Title>
            <Subtitle>Te mandamos un código a {email.trim()}. Si no lo ves, fijate en spam y marcalo como “No es spam”.</Subtitle>
            <Field label="Código" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 8))}
              keyboardType="number-pad" autoComplete="one-time-code" placeholder="123456" onSubmitEditing={() => code.length >= 6 && verify()} />
            <ErrorBox message={error} />
            {info ? <Text style={{ color: colors.accent, fontFamily: fonts.body, marginBottom: 8 }}>{info}</Text> : null}
            <Button label="Entrar" onPress={verify} disabled={code.length < 6} loading={busy} />
            <View style={{ height: 12 }} />
            <Button label="Mandame otro código" variant="ghost" loading={busy} onPress={async () => { setCode(""); await sendCode(); }} />
            <View style={{ height: 12 }} />
            <Button label="Cambiar email" variant="ghost" onPress={() => { setSent(false); setCode(""); setError(null); }} />
          </>
        )}
      </View>
    </Screen>
  );
}
