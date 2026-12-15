import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Gift, Heart, Smartphone, Sparkles, Ticket } from "lucide-react";

export default function WelcomePage() {
  return (
    <main className="min-h-dvh overflow-hidden bg-transparent text-[#fff4d2]">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-3">
          <img src="/kado-icon.png.jpeg" alt="Logo KEIKEN" className="size-14 rounded-2xl border border-white/20 bg-[#fff4d2] object-contain p-1 shadow-lg" />
          <div>
            <p className="font-serif text-[10px] tracking-[0.38em] text-[#e9dcc0]">マンガカフェ · ラーメン</p>
            <p className="font-serif text-xl font-bold tracking-tight">KEIKEN <span className="text-accent">Kado</span></p>
          </div>
        </div>
        <span className="rounded-full border border-border px-3 py-1 text-[10px] font-semibold tracking-[0.2em] text-[#fff4d2]">PROGRAMA DE LEALTAD</span>
      </header>

      <section className="relative mx-auto grid w-full max-w-5xl items-center gap-8 px-5 pb-12 pt-7 md:grid-cols-[1.05fr_0.95fr] md:gap-12 md:pb-20 md:pt-12">
        <div className="relative z-10">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-accent/10 px-3 py-1.5 text-xs font-semibold tracking-wide text-accent-ink">
            <Sparkles className="size-4" /> CADA VISITA CUENTA
          </p>
          <h1 className="max-w-xl font-serif text-5xl font-bold leading-[0.98] tracking-tight text-[#fff4d2] [text-shadow:2px_3px_0_#17120f,0_5px_18px_#000] sm:text-6xl">
            Tus visitas tienen <span className="text-accent">recompensa.</span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-7 text-[#fff0d1] [text-shadow:0_2px_5px_#000]">
            Disfruta KEIKEN, acumula sellos con tus visitas y desbloquea premios. Tu tarjeta de lealtad siempre estará contigo en el celular.
          </p>
          <Link to="/cuenta" className="mt-7 inline-flex w-full items-center justify-center gap-3 rounded-full bg-accent px-6 py-4 text-base font-semibold text-accent-fg shadow-md transition hover:opacity-90 sm:w-auto">
            Inicia sesión / regístrate aquí <ArrowRight className="size-5" />
          </Link>
          <p className="mt-3 text-xs font-semibold text-[#fff0d1] [text-shadow:0_2px_4px_#000]">Gratis · Digital · Fácil de usar</p>
        </div>

        <div className="relative mx-auto w-full max-w-sm">
          <div className="absolute -right-8 top-3 size-28 rounded-full bg-accent/10 blur-2xl" />
          <div className="relative rotate-2 overflow-hidden rounded-[2rem] border border-border bg-surface p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <p className="font-serif text-xs tracking-[0.25em] text-secondary">KEIKEN Kado</p>
                <p className="mt-1 text-[10px] tracking-widest text-tertiary">LOYALTY CLUB</p>
              </div>
              <Gift className="size-6 text-accent" />
            </div>
            <div className="py-6 text-center">
              <p className="font-serif text-3xl font-bold">¡Colecciona<br />tus sellos!</p>
              <p className="mt-2 text-sm text-secondary">Cada visita te acerca a un premio.</p>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {Array.from({ length: 10 }, (_, i) => (
                <div key={i} className={`flex aspect-square items-center justify-center overflow-hidden rounded-full border-2 ${i < 5 ? "border-accent bg-accent/10" : "border-dashed border-border"}`}>
                  {i < 5 ? <img src={i % 2 === 0 ? "/cat.PNG" : "/dog.PNG"} alt="" className="size-full object-contain p-0.5" /> : <span className="text-xs text-tertiary">{i + 1}</span>}
                </div>
              ))}
            </div>
            <div className="mt-5 rounded-xl bg-inset px-4 py-3 text-center">
              <p className="text-[10px] tracking-[0.25em] text-tertiary">TU PRÓXIMO PREMIO</p>
              <p className="mt-1 font-serif text-lg font-semibold">Está más cerca de lo que crees.</p>
            </div>
            <div className="mt-4 flex items-center justify-between text-[10px] tracking-widest text-tertiary">
              <span>マンガ · ラーメン</span><span>KEIKEN CLUB</span>
            </div>
          </div>
          <div className="absolute -bottom-7 -left-5 flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 shadow-lg">
            <div className="flex -space-x-3">
              <img src="/cat.PNG" alt="Mascota gato KEIKEN" className="size-12 rounded-full border-2 border-surface bg-inset object-contain" />
              <img src="/dog.PNG" alt="Mascota perro KEIKEN" className="size-12 rounded-full border-2 border-surface bg-inset object-contain" />
            </div>
            <div><p className="font-serif text-sm font-semibold">¡Te esperamos!</p><p className="text-[10px] text-secondary">El club KEIKEN</p></div>
          </div>
        </div>
      </section>

      <section className="border-y border-white/20 bg-black/35 backdrop-blur-[2px]">
        <div className="mx-auto grid max-w-5xl gap-6 px-5 py-10 sm:grid-cols-3">
          <div className="flex gap-3"><span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent"><Ticket className="size-5" /></span><div><h2 className="font-serif font-semibold text-[#fff4d2] [text-shadow:1px_2px_3px_#000]">Acumula sellos</h2><p className="mt-1 text-sm leading-6 text-[#f5e9ca]">Registra tus visitas y sigue tu progreso desde tu celular.</p></div></div>
          <div className="flex gap-3"><span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent"><Gift className="size-5" /></span><div><h2 className="font-serif font-semibold text-[#fff4d2] [text-shadow:1px_2px_3px_#000]">Desbloquea premios</h2><p className="mt-1 text-sm leading-6 text-[#f5e9ca]">Consulta los premios disponibles y canjéalos en caja.</p></div></div>
          <div className="flex gap-3"><span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent"><Smartphone className="size-5" /></span><div><h2 className="font-serif font-semibold text-[#fff4d2] [text-shadow:1px_2px_3px_#000]">Siempre contigo</h2><p className="mt-1 text-sm leading-6 text-[#f5e9ca]">Guarda un acceso directo a tu tarjeta en la pantalla de inicio.</p></div></div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-5 py-12">
        <div className="rounded-[2rem] bg-[#242321] px-6 py-9 text-center text-[#f8f1e6] sm:px-12">
          <Heart className="mx-auto size-7 text-[#e5a09b]" />
          <p className="mt-3 font-serif text-3xl font-bold">Únete al club KEIKEN</p>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[#d7d0c6]">Crea tu tarjeta digital en unos pasos. Después podrás guardarla en la pantalla de inicio de tu teléfono para tenerla a la mano en cada visita.</p>
          <Link to="/cuenta" className="mt-6 inline-flex items-center justify-center gap-2 rounded-full bg-[#f5eee2] px-6 py-3 font-semibold text-[#242321] transition hover:opacity-90">Inicia sesión / regístrate aquí <ArrowRight className="size-4" /></Link>
        </div>
      </section>

      <footer className="mx-auto max-w-5xl px-5 pb-8 text-center text-xs font-semibold text-[#fff0d1] [text-shadow:0_2px_4px_#000]">
        KEIKEN · Manga Café & Ramen
      </footer>
    </main>
  );
}
