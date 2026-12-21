// Datos del club abierto (club, plantel, partidos), compartidos entre sus pestañas.
import { createContext, useContext, type ReactNode } from "react";
import { useUserId } from "./auth";
import { getClub, getMatches, type ClubDetail, type MatchFull } from "./data";
import { useLoad } from "./useLoad";

interface ClubState {
  detail: ClubDetail | null;
  matches: MatchFull[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  playerName: (id: string) => string;
}

const Ctx = createContext<ClubState | null>(null);

export function ClubProvider({ clubId, children }: { clubId: string; children: ReactNode }) {
  const userId = useUserId();
  const { data, loading, error, reload } = useLoad(async () => {
    if (!userId) return null;
    const [detail, matches] = await Promise.all([getClub(clubId, userId), getMatches(clubId)]);
    return { detail, matches };
  }, [clubId, userId]);
  const names = new Map((data?.detail.players ?? []).map((p) => [p.id, p.name]));
  return (
    <Ctx.Provider value={{
      detail: data?.detail ?? null, matches: data?.matches ?? [], loading, error, reload,
      playerName: (id) => names.get(id) ?? "?",
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useClub(): ClubState {
  const c = useContext(Ctx);
  if (!c) throw new Error("useClub fuera de ClubProvider");
  return c;
}
