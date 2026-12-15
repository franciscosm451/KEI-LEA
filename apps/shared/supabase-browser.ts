import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

type BrowserEnv = {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
};

const env = (import.meta as ImportMeta & { env?: BrowserEnv }).env ?? {};

let browserClient: SupabaseClient<Database> | undefined;

/**
 * Browser-only Supabase client.
 * Uses a publishable key; table access remains blocked by the project's RLS
 * and SQL grants. Never place a secret/service-role key in VITE_* variables.
 */
export function getSupabaseBrowserClient(): SupabaseClient<Database> {
  if (typeof window === "undefined") {
    throw new Error("El cliente de Supabase del navegador no puede ejecutarse en el servidor.");
  }
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Faltan VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY.");
  }
  if (!browserClient) {
    browserClient = createClient<Database>(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return browserClient;
}
