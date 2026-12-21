// Lee y limpia la configuración de Supabase que viene del .env / Vercel.
// Separado de supabase.ts para poder testearlo sin crear el cliente.

export interface SupabaseConfig {
  url: string;
  key: string;
  /** Mensaje para mostrar si algo está mal configurado; null si está todo bien. */
  problem: string | null;
}

/**
 * Deja solo "https://xxxx.supabase.co": saca espacios, comillas, la barra final
 * y cualquier ruta pegada de más (por ejemplo /rest/v1/ o /auth/v1).
 */
export function normalizeSupabaseUrl(raw: string): { url: string; problem: string | null } {
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  if (!cleaned) return { url: "", problem: "Falta EXPO_PUBLIC_SUPABASE_URL." };
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`);
  } catch {
    return { url: "", problem: `EXPO_PUBLIC_SUPABASE_URL no es una dirección válida: "${cleaned}".` };
  }
  if (u.hostname === "supabase.com" || u.hostname.endsWith(".supabase.com"))
    return {
      url: "",
      problem: "EXPO_PUBLIC_SUPABASE_URL tiene la dirección del panel de Supabase. Tiene que ser la Project URL: https://<tu-id>.supabase.co",
    };
  return { url: u.origin, problem: null };
}

export function readConfig(rawUrl: string | undefined, rawKey: string | undefined): SupabaseConfig {
  const { url, problem } = normalizeSupabaseUrl(rawUrl ?? "");
  const key = (rawKey ?? "").trim().replace(/^["']|["']$/g, "");
  if (problem) return { url, key, problem };
  if (!key) return { url, key, problem: "Falta EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY." };
  if (key.startsWith("sb_secret_"))
    return { url, key: "", problem: "Pusiste la secret key. Usá la publishable key (sb_publishable_...) y borrá la secret de Vercel." };
  return { url, key, problem: null };
}
