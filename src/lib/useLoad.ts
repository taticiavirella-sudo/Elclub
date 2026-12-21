// Carga datos asincrónicos y expone { data, error, loading, reload }.
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { errorText } from "./supabase";

export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const loadRef = useRef(load);
  loadRef.current = load;

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setData(await loadRef.current());
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  // Recarga cada vez que la pantalla vuelve a verse (por ejemplo, después de cargar un partido).
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  return { data, error, loading, reload };
}
