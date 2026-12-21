// Conexión con Supabase (base de datos + usuarios).
// La URL y la clave pública (publishable key, sb_publishable_...) se configuran en .env / Vercel (ver SETUP.md).
// También acepta la clave vieja "anon" por compatibilidad, pero Supabase la retira a principios de 2027.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";
import { readConfig } from "./config";

const config = readConfig(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
);

/** Si la configuración está mal, el motivo para mostrar en pantalla. */
export const configProblem = config.problem;
export const isConfigured = !config.problem;

export const supabase = createClient(config.url || "http://localhost", config.key || "falta-configurar", {
  auth: {
    // En web la sesión se guarda en el navegador; en el celular, en AsyncStorage.
    storage: Platform.OS === "web" ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    // En web: si alguien toca el link del email en vez de escribir el código, la sesión
    // viene en la dirección y la tomamos igual. En el celular no aplica.
    detectSessionInUrl: Platform.OS === "web",
  },
});

/** Convierte un error de Supabase en un mensaje para mostrar. */
export function errorText(e: unknown): string {
  const msg = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "";
  if (!msg) return "Algo salió mal. Probá de nuevo.";
  if (/Invalid path specified/i.test(msg))
    return "La dirección de Supabase está mal configurada (EXPO_PUBLIC_SUPABASE_URL). Revisala en Vercel y volvé a publicar.";
  if (/Invalid API key|No API key/i.test(msg))
    return "La clave de Supabase está mal configurada (EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY). Revisala en Vercel y volvé a publicar.";
  if (/rate limit/i.test(msg)) return "Se pidieron demasiados códigos. Esperá un rato y probá de nuevo.";
  if (/Failed to fetch|Network request failed/i.test(msg)) return "No hay conexión con el servidor. Revisá tu internet.";
  return msg;
}
