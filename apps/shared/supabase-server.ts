import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export type SupabaseServerConfig = {
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  SUPABASE_SECRET_KEY: string;
};

export type VerifiedSupabaseUser = {
  user: User;
  accessToken: string;
};

/**
 * Creates a privileged server-only client for Hono route handlers.
 * Keep SUPABASE_SECRET_KEY in server bindings only; never expose it to Vite.
 */
export function createSupabaseAdmin(config: SupabaseServerConfig): SupabaseClient<Database> {
  if (!config.SUPABASE_URL || !config.SUPABASE_SECRET_KEY) {
    throw new Error("Falta configurar SUPABASE_URL o SUPABASE_SECRET_KEY en el servidor.");
  }
  return createClient<Database>(config.SUPABASE_URL, config.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/**
 * Validates a bearer token against Supabase Auth.
 * Do not authorize from decoded JWT claims or client-provided user metadata.
 */
export async function verifySupabaseBearer(
  config: Pick<SupabaseServerConfig, "SUPABASE_URL" | "SUPABASE_PUBLISHABLE_KEY">,
  authorization: string | undefined,
): Promise<VerifiedSupabaseUser | null> {
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  if (!match || !config.SUPABASE_URL || !config.SUPABASE_PUBLISHABLE_KEY) return null;

  const token = match[1].trim();
  if (!token) return null;

  const authClient = createClient(config.SUPABASE_URL, config.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user || !data.user.email_confirmed_at) return null;

  return { user: data.user, accessToken: token };
}
