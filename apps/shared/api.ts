import { getSupabaseBrowserClient } from "./supabase-browser";

/**
 * Same-origin API fetch that forwards the active Supabase access token to Hono.
 * The backend must still verify the token and enforce staff/customer permissions.
 */
export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const supabase = getSupabaseBrowserClient();
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session?.access_token) {
    headers.set("Authorization", `Bearer ${data.session.access_token}`);
  }
  return fetch(input, { ...init, headers });
}
