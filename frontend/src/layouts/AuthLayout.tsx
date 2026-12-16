import { Suspense } from "react";
import { Outlet } from "react-router-dom";

import { LoadingState } from "@/design-system";

import { IconLock } from "@/components/icons";

export function AuthLayout() {
  return (
    <div className="force-light relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[#f0f4f8] px-3 py-3 sm:px-6 auth-split:py-2 auth-roomy:py-10">
      {/* Ambient background */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="auth-ambient absolute top-[8%] left-[12%] h-72 w-72 rounded-full bg-[#3b82f6]/20 blur-3xl" />
        <div className="auth-ambient-delayed absolute right-[10%] bottom-[12%] h-80 w-80 rounded-full bg-[#14b8a6]/15 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#ffffff_0%,#f0f4f8_55%,#e8edf4_100%)]" />
      </div>

      {/* Single login container */}
      <div className="auth-card relative z-10 w-full max-w-[440px] animate-slide-up overflow-hidden rounded-3xl auth-split:grid auth-split:max-w-[920px] auth-split:grid-cols-[1fr_1.15fr] auth-split:grid-rows-[1fr_auto] auth-roomy:rounded-[28px] border border-slate-200/90 bg-white shadow-[0_8px_40px_-12px_rgba(30,64,175,0.18)]">
        {/* Brand */}
        <header className="border-b border-slate-100 px-5 pt-5 pb-4 text-center auth-split:flex auth-split:flex-col auth-split:items-center auth-split:justify-center auth-split:border-b-0 auth-roomy:px-10 auth-roomy:pt-8 auth-roomy:pb-6">
          <img
            src="/sauvida-logo.png"
            alt="SauVida — Fé que inspira, cuidado que transforma"
            className="mx-auto aspect-[10/7] h-auto w-[clamp(7rem,22dvh,12.5rem)] object-cover auth-split:w-[clamp(9rem,36dvh,17rem)]"
            width={200}
            height={140}
          />
          <p className="mt-3 text-[10px] font-bold tracking-[0.18em] auth-roomy:mt-4 auth-roomy:tracking-[0.22em] text-slate-400 uppercase">
            SGCS 2026 • Sistema Clínico
          </p>
          <p className="mx-auto mt-3 hidden max-w-xs text-sm auth-split:block [@media(min-height:45rem)]:block leading-relaxed text-slate-500 italic">
            Cuidar de vidas é a nossa missão, servir com amor é o nosso propósito.
          </p>
        </header>

        {/* Form */}
        <div className="px-5 py-5 sm:px-8 auth-split:col-start-2 auth-split:row-span-2 auth-split:row-start-1 auth-split:flex auth-split:flex-col auth-split:justify-center auth-split:border-l auth-split:border-slate-100 auth-split:py-4 auth-roomy:px-10 auth-roomy:py-9">
          <Suspense fallback={<LoadingState message="A carregar..." />}>
            <Outlet />
          </Suspense>
        </div>

        {/* Card footer */}
        <footer className="border-t border-slate-100 bg-slate-50/80 px-5 py-3 text-center auth-roomy:px-10 auth-roomy:py-5">
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <IconLock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            Acesso reservado à equipa SauVida
          </p>
          <p className="mt-2 hidden text-[11px] text-slate-400 auth-roomy:block [@media(min-height:45rem)]:block">
            © 2026 SauVida. Todos os direitos reservados.
          </p>
        </footer>
      </div>
    </div>
  );
}
