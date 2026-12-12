import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "./supabase-browser";

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await getSupabaseBrowserClient().auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) throw error;
  return data;
}

export async function sendPasswordRecovery(email: string, redirectTo: string) {
  const { error } = await getSupabaseBrowserClient().auth.resetPasswordForEmail(
    email.trim().toLowerCase(),
    { redirectTo },
  );
  if (error) throw error;
}

export async function setNewPassword(password: string) {
  if (password.length < 8) throw new Error("La contraseña debe tener al menos 8 caracteres.");
  const { data, error } = await getSupabaseBrowserClient().auth.updateUser({ password });
  if (error) throw error;
  return data.user;
}

export async function signOut() {
  const { error } = await getSupabaseBrowserClient().auth.signOut();
  if (error) throw error;
}

export async function getCurrentSession(): Promise<Session | null> {
  const { data, error } = await getSupabaseBrowserClient().auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function getCurrentUser(): Promise<User | null> {
  const { data, error } = await getSupabaseBrowserClient().auth.getUser();
  if (error) throw error;
  return data.user;
}

export function onAuthChange(callback: (event: AuthChangeEvent, session: Session | null) => void) {
  const { data } = getSupabaseBrowserClient().auth.onAuthStateChange(callback);
  return () => data.subscription.unsubscribe();
}

/** Public customer registration; staff access still requires a staff_members row. */
export async function signUpWithEmail(email: string, password: string, fullName: string) {
  const { data, error } = await getSupabaseBrowserClient().auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: { full_name: fullName.trim() },
      emailRedirectTo: "https://kei-lea-tarjeta-preview-git-preview-80c6a5-franciscosm451-9285.vercel.app",
    },
  });
  if (error) throw error;
  return data;
}
