// Compartir por WhatsApp: abre WhatsApp con el texto listo para mandar al grupo.
import { Linking, Platform } from "react-native";

/** Dirección pública de la app (ej: https://elclub.app). Se configura en .env. */
export const APP_URL = (process.env.EXPO_PUBLIC_APP_URL ?? "").replace(/\/$/, "");

export function appLink(path: string): string {
  if (APP_URL) return APP_URL + path;
  if (Platform.OS === "web" && typeof window !== "undefined") return window.location.origin + path;
  return path;
}

export function shareWhatsApp(text: string) {
  return Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`);
}
