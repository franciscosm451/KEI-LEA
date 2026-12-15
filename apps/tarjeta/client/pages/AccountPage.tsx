import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, UserRound, LockKeyhole, Smartphone } from "lucide-react";
import { getCurrentUser, registerWithPhone, signInWithPhone, getAccountStatus } from "../../../shared/auth-client";

type Mode = "signup" | "login";

export default function AccountPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signup");
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getCurrentUser().then((user) => {
      if (active && user) navigate("/tarjeta", { replace: true });
    }).catch(() => {});
    return () => { active = false; };
  }, [navigate]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "signup") {
        if (password !== confirmPassword) throw new Error("Las contraseñas no coinciden.");
        await registerWithPhone(phone, password, fullName, nickname);
      } else {
        await signInWithPhone(phone, password);
        const status = await getAccountStatus();
        if (status.passwordResetRequired) {
          navigate("/tarjeta", { replace: true });
          return;
        }
      }
      navigate("/tarjeta", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo completar el acceso.");
    } finally {
      setBusy(false);
    }
  }

  const fieldClass = "mt-1.5 w-full rounded-xl border border-[#d6c397] bg-[#242424] px-4 py-3 text-sm text-white caret-white placeholder:text-white/45 outline-none transition focus:border-[#ed262e] focus:ring-2 focus:ring-[#ed262e]/20";

  return (
    <main className="min-h-dvh bg-transparent px-4 py-6 text-[#fff4d2]">
      <div className="mx-auto w-full max-w-md">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-[#fff0d1] [text-shadow:0_2px_4px_#000] hover:text-white">
          <ArrowLeft className="size-4" /> Volver a KEIKEN Kado
        </Link>

        <section className="mt-5 overflow-hidden rounded-[2rem] border border-[#d6c397] bg-[#fff4d2] text-[#17120f] shadow-2xl">
          <div className="bg-[#171717] px-6 py-7 text-center text-[#fff4d2]">
            <img src="/kado-icon.png.jpeg" alt="Logo KEIKEN" className="mx-auto size-24 rounded-3xl border border-[#d6c397]/50 bg-[#fff4d2] object-contain p-2 shadow-xl" />
            <p className="mt-4 font-serif text-[10px] tracking-[0.35em] text-[#e9dcc0]">マンガカフェ · ラーメン</p>
            <h1 className="mt-2 font-serif text-3xl">KEIKEN Kado</h1>
            <p className="mt-2 text-sm text-[#e8ddc7]">Tu tarjeta de lealtad digital empieza aquí.</p>
          </div>

          <div className="p-5 sm:p-7">
            <div className="grid grid-cols-2 rounded-xl bg-[#e9dfc7] p-1">
              <button type="button" onClick={() => { setMode("signup"); setError(""); }} className={`rounded-lg px-3 py-3 text-sm font-bold transition ${mode === "signup" ? "bg-[#ed262e] text-white shadow" : "text-[#51483d]"}`}>
                Registrarme
              </button>
              <button type="button" onClick={() => { setMode("login"); setError(""); }} className={`rounded-lg px-3 py-3 text-sm font-bold transition ${mode === "login" ? "bg-[#ed262e] text-white shadow" : "text-[#51483d]"}`}>
                Iniciar sesión
              </button>
            </div>

            <div className="mt-6">
              <h2 className="font-serif text-2xl">{mode === "signup" ? "¡Forma parte del club!" : "¡Qué bueno verte de nuevo!"}</h2>
              <p className="mt-1 text-sm leading-6 text-[#51483d]">
                {mode === "signup" ? "Regístrate aquí para crear tu tarjeta y empezar a juntar sellos." : "Ingresa con tu número de celular y contraseña para ver tu tarjeta."}
              </p>
            </div>

            <form onSubmit={submit} className="mt-5 space-y-4">
              {mode === "signup" && <>
                <label className="block text-sm font-semibold text-[#393127]">
                  <span className="inline-flex items-center gap-2"><UserRound className="size-4" /> Nombre completo</span>
                  <input required type="text" autoComplete="name" maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Tu nombre" className={fieldClass} />
                </label>
                <label className="block text-sm font-semibold text-[#393127]">
                  Nickname personalizado
                  <input required type="text" minLength={3} maxLength={24} pattern="[A-Za-z0-9_-]+" autoComplete="nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="Ej. KadoFan_24" className={fieldClass} />
                  <span className="mt-1 block text-xs font-normal text-[#74654e]">De 3 a 24 caracteres; puedes usar letras, números y guion bajo.</span>
                </label>
              </>}

              <label className="block text-sm font-semibold text-[#393127]">
                <span className="inline-flex items-center gap-2"><Smartphone className="size-4" /> Número de celular</span>
                <input required type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10 dígitos" className={fieldClass} />
              </label>

              <label className="block text-sm font-semibold text-[#393127]">
                <span className="inline-flex items-center gap-2"><LockKeyhole className="size-4" /> Contraseña</span>
                <input required type="password" minLength={8} maxLength={72} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 8 caracteres" className={fieldClass} />
              </label>

              {mode === "signup" && <label className="block text-sm font-semibold text-[#393127]">
                Confirmar contraseña
                <input required type="password" minLength={8} maxLength={72} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Escribe de nuevo tu contraseña" className={fieldClass} />
              </label>}

              {error && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-sm text-red-800">{error}</p>}

              <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ed262e] px-5 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-[#d91e26] disabled:cursor-wait disabled:opacity-60">
                {busy ? "Un momento…" : mode === "signup" ? "Crear mi tarjeta" : "Entrar a mi tarjeta"}
                {!busy && <ArrowRight className="size-4" />}
              </button>
            </form>

            {mode === "signup" ? (
              <p className="mt-4 text-center text-xs leading-5 text-[#74654e]">No enviaremos SMS ni correo. Si algún día pierdes el acceso, el personal de KEIKEN podrá ayudarte en Caja después de comprobar tu identidad.</p>
            ) : (
              <p className="mt-4 text-center text-xs leading-5 text-[#74654e]">¿Olvidaste tu contraseña? Acude a KEIKEN Kado para recibir ayuda en Caja.</p>
            )}
          </div>
        </section>
        <p className="mt-5 text-center text-xs font-semibold text-[#fff0d1] [text-shadow:0_2px_4px_#000]">KEIKEN · Manga Café & Ramen</p>
      </div>
    </main>
  );
}
