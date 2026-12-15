import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "./supabase-browser";
import { apiFetch } from "./api";

const AUTH_REDIRECT_URL = "https://keiken-kado.vercel.app";

export async function signInWithEmail(email: string, password: string) {
  const normalizedEmail = email.trim().toLowerCase();
  let loginEmail = normalizedEmail;
  // Staff accounts may share a Supabase user with a customer card whose
  // Auth email is now the phone-derived internal address. Resolve that
  // address server-side so Caja staff can continue entering their email.
  try {
    const response = await apiFetch("/app-api/staff-login-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: normalizedEmail }),
    });
    const result = await response.json().catch(() => ({}));
    if (response.ok && typeof result.email === "string" && result.email) {
      loginEmail = result.email;
    }
  } catch {
    // Keep the normal email login as a fallback if the lookup is unavailable.
  }
  const { data, error } = await getSupabaseBrowserClient().auth.signInWithPassword({
    email: loginEmail,
    password,
  });
  if (error) throw error;
  return data;
}

function normalizeMexicanPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 10) return "+52" + digits;
  if (digits.length === 12 && digits.startsWith("52")) return "+" + digits;
  return value.trim();
}

function phoneAuthEmail(value: string) {
  const normalized = normalizeMexicanPhone(value);
  const digits = normalized.replace(/\D/g, "");
  return `celular-${digits}@clientes.kei-lea.invalid`;
}

export async function signInWithPhone(phone: string, password: string) {
  const { data, error } = await getSupabaseBrowserClient().auth.signInWithPassword({
    email: phoneAuthEmail(phone),
    password,
  });
  if (error) throw error;
  return data;
}

export async function registerWithPhone(phone: string, password: string, fullName: string, nickname: string) {
  const response = await apiFetch("/app-api/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phone: normalizeMexicanPhone(phone), password, name: fullName, nickname }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "No se pudo crear la cuenta.");
  return signInWithPhone(phone, password);
}

export async function getAccountStatus(): Promise<{ passwordResetRequired: boolean }> {
  const response = await apiFetch("/app-api/account-status");
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "No se pudo consultar el estado de la cuenta.");
  return { passwordResetRequired: Boolean(result.passwordResetRequired) };
}

export async function sendPasswordRecovery(email: string) {
  const { error } = await getSupabaseBrowserClient().auth.resetPasswordForEmail(
    email.trim().toLowerCase(),
    { redirectTo: AUTH_REDIRECT_URL },
  );
  if (error) throw error;
}

export async function setNewPassword(password: string) {
  if (password.length < 8 || password.length > 72) throw new Error("La contraseña debe tener entre 8 y 72 caracteres.");
  const response = await apiFetch("/app-api/password-reset-complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "No se pudo completar la recuperación.");
  return getCurrentUser();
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
      emailRedirectTo: AUTH_REDIRECT_URL,
    },
  });
  if (error) throw error;
  return data;
}
