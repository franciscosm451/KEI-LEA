import type { Context } from "hono";
import type { User } from "@supabase/supabase-js";
import { verifySupabaseBearer } from "../shared/supabase-server";

type Bindings = {
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
};

export type AppUser = {
  id: string;
  email: string;
  name: string | null;
};

const requestUsers = new WeakMap<object, Promise<AppUser | null>>();

/**
 * Supabase Auth replacement for the Glide-generated auth helper.
 * Verifies the bearer token remotely on every request and caches only within
 * this request. Staff authorization must still come from staff_members.role.
 */
export function auth(c: Context<{ Bindings: Bindings }>) {
  return {
    user: async (): Promise<AppUser | null> => {
      let pending = requestUsers.get(c);
      if (!pending) {
        pending = (async () => {
          const verified = await verifySupabaseBearer(
            {
              SUPABASE_URL: c.env.SUPABASE_URL ?? "",
              SUPABASE_PUBLISHABLE_KEY: c.env.SUPABASE_PUBLISHABLE_KEY ?? "",
            },
            c.req.header("Authorization"),
          );
          if (!verified) return null;
          const user: User = verified.user;
          const email = user.email?.trim().toLowerCase();
          if (!email) return null;
          const metadata = user.user_metadata ?? {};
          const name = typeof metadata.full_name === "string"
            ? metadata.full_name
            : typeof metadata.name === "string" ? metadata.name : null;
          return { id: user.id, email, name };
        })();
        requestUsers.set(c, pending);
      }
      return pending;
    },
  };
}
