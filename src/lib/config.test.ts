import { describe, expect, it } from "vitest";
import { normalizeSupabaseUrl, readConfig } from "./config";

describe("normalizeSupabaseUrl", () => {
  it("deja solo el origen", () => {
    for (const raw of [
      "https://abc.supabase.co",
      "https://abc.supabase.co/",
      "https://abc.supabase.co/rest/v1/",
      "https://abc.supabase.co/auth/v1",
      "  https://abc.supabase.co/ ",
      '"https://abc.supabase.co"',
      "abc.supabase.co",
    ]) expect(normalizeSupabaseUrl(raw)).toEqual({ url: "https://abc.supabase.co", problem: null });
  });
  it("avisa si falta o si es la dirección del panel", () => {
    expect(normalizeSupabaseUrl("").problem).toMatch(/Falta/);
    expect(normalizeSupabaseUrl("https://supabase.com/dashboard/project/abc").problem).toMatch(/panel/);
    expect(normalizeSupabaseUrl("http://").problem).toMatch(/válida/);
  });
});

describe("readConfig", () => {
  it("acepta la publishable key", () => {
    expect(readConfig("https://abc.supabase.co/", "sb_publishable_x")).toEqual({ url: "https://abc.supabase.co", key: "sb_publishable_x", problem: null });
  });
  it("rechaza la secret key y la clave vacía", () => {
    expect(readConfig("https://abc.supabase.co", "sb_secret_x").problem).toMatch(/secret/);
    expect(readConfig("https://abc.supabase.co", " ").problem).toMatch(/Falta/);
  });
});
