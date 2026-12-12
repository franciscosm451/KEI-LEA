import { getSupabaseBrowserClient } from "./supabase-browser";

/**
 * Sends authenticated API requests to the shared Supabase Edge Function.
 * Only the user's short-lived access token is forwarded; secret keys never
 * leave Supabase.
 */
export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;

  const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  const requestUrl = new URL(raw, window.location.origin);
  const headers = new Headers(init.headers);
  if (requestUrl.pathname === "/app-api" || requestUrl.pathname.startsWith("/app-api/")) {
    const env = (import.meta as ImportMeta & { env?: { VITE_SUPABASE_URL?: string; VITE_SUPABASE_PUBLISHABLE_KEY?: string } }).env ?? {};
    const base = env.VITE_SUPABASE_URL;
    if (!env.VITE_SUPABASE_PUBLISHABLE_KEY) throw new Error("Falta configurar VITE_SUPABASE_PUBLISHABLE_KEY.");
    headers.set("apikey", env.VITE_SUPABASE_PUBLISHABLE_KEY);
    if (!base) throw new Error("Falta configurar VITE_SUPABASE_URL.");
    requestUrl.pathname = "/functions/v1/kei-api" + requestUrl.pathname;
    requestUrl.host = new URL(base).host;
    requestUrl.protocol = new URL(base).protocol;
    requestUrl.port = new URL(base).port;
  }

  if (data.session?.access_token) {
    headers.set("Authorization", "Bearer " + data.session.access_token);
  }
  return fetch(requestUrl.toString(), { ...init, headers });
}
