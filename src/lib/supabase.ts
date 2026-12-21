// Conexión con Supabase (base de datos + usuarios).
// La URL y la clave pública se configuran en el archivo .env (ver SETUP.md).
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isConfigured = Boolean(url && anonKey);

export const supabase = createClient(url || "http://localhost", anonKey || "falta-configurar", {
  auth: {
    // En web la sesión se guarda en el navegador; en el celular, en AsyncStorage.
    storage: Platform.OS === "web" ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

/** Convierte un error de Supabase en un mensaje para mostrar. */
export function errorText(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return "Algo salió mal. Probá de nuevo.";
}
