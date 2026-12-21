import { useLocalSearchParams } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { ClubProvider, useClub } from "@/lib/club";
import { colors, fonts } from "@/ui/theme";

function ClubTabs() {
  const { detail } = useClub();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.accent,
        headerTitleStyle: { fontFamily: fonts.display, fontSize: 22 },
        headerTitle: detail?.club.name ?? "",
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.accent, borderTopWidth: 2, height: 58 },
        tabBarActiveTintColor: "#000",
        tabBarActiveBackgroundColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: fonts.display, fontSize: 17, letterSpacing: 1, textTransform: "uppercase" },
        tabBarIconStyle: { display: "none" },
        tabBarIcon: () => null,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Partidos" }} />
      <Tabs.Screen name="tabla" options={{ title: "Tabla" }} />
      <Tabs.Screen name="club" options={{ title: "Club" }} />
    </Tabs>
  );
}

export default function ClubLayout() {
  const { clubId } = useLocalSearchParams<{ clubId: string }>();
  return (
    <ClubProvider clubId={String(clubId)}>
      <ClubTabs />
    </ClubProvider>
  );
}
