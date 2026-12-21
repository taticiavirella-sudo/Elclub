import { Barlow_400Regular, Barlow_600SemiBold } from "@expo-google-fonts/barlow";
import { BarlowCondensed_600SemiBold, BarlowCondensed_700Bold } from "@expo-google-fonts/barlow-condensed";
import { useFonts } from "expo-font";
import { DarkTheme, Stack, ThemeProvider, router, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Pressable, Text } from "react-native";
import { AuthProvider, useAuth } from "@/lib/auth";
import { colors, fonts } from "@/ui/theme";

SplashScreen.preventAutoHideAsync();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, primary: colors.accent, text: colors.text, border: colors.line },
};

/** Flecha para volver. Si se entró por un link directo (sin historial), lleva a Mis clubes. */
function BackButton() {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Volver" hitSlop={12} style={{ paddingHorizontal: 8 }}
      onPress={() => (router.canGoBack() ? router.back() : router.replace("/clubes"))}>
      <Text style={{ color: colors.accent, fontSize: 28, lineHeight: 30 }}>‹</Text>
    </Pressable>
  );
}
const withBack = { headerLeft: () => <BackButton /> };

/** Si no hay sesión, manda al ingreso (salvo que ya esté ahí o en un link de invitación). */
function AuthGate() {
  const { session, loading } = useAuth();
  const segments = useSegments();
  useEffect(() => {
    if (loading) return;
    const first = segments[0] as string | undefined;
    const isPublic = first === "login" || first === "unirse";
    if (!session && !isPublic) router.replace("/login");
  }, [session, loading, segments]);
  return null;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Barlow_400Regular, Barlow_600SemiBold, BarlowCondensed_600SemiBold, BarlowCondensed_700Bold });
  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync();
  }, [fontsLoaded]);
  if (!fontsLoaded) return null;

  return (
    <AuthProvider>
      <ThemeProvider value={theme}>
        <StatusBar style="light" />
        <AuthGate />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.bg },
            headerTintColor: colors.accent,
            headerTitleStyle: { fontFamily: fonts.display, fontSize: 22 },
            contentStyle: { backgroundColor: colors.bg },
            headerShadowVisible: false,
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="clubes" options={{ title: "Mis clubes" }} />
          <Stack.Screen name="club/[clubId]" options={{ headerShown: false }} />
          <Stack.Screen name="partido/[matchId]" options={{ title: "Partido", ...withBack }} />
          <Stack.Screen name="partido/editar" options={{ title: "Partido", ...withBack }} />
          <Stack.Screen name="jugador/[playerId]" options={{ title: "Jugador", ...withBack }} />
          <Stack.Screen name="unirse/[code]" options={{ title: "Unirse al club", ...withBack }} />
        </Stack>
      </ThemeProvider>
    </AuthProvider>
  );
}
