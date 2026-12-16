import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { isAxiosError } from "axios";

import { IconEye, IconEyeOff, IconKey, IconLogin, IconUser } from "@/components/icons";
import { useAuth } from "@/contexts/AuthContext";
import { takeSessionNotice } from "@/utils/auth-storage";
import { loginSchema, type LoginFormData } from "@/utils/validation";
import { getRoleDashboardPath } from "@/utils/roleRouting";

function FieldIcon({ children }: { children: React.ReactNode }) {
  return (
    <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate-400">
      {children}
    </span>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [errorMessage, setErrorMessage] = useState<string | null>(() => takeSessionNotice());
  const [showRecoveryHint, setShowRecoveryHint] = useState(false);
  /** Caps Lock ligado ao escrever a palavra-passe: a causa mais comum de «palavra-passe errada». */
  const [capsLock, setCapsLock] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = async (data: LoginFormData) => {
    setErrorMessage(null);
    try {
      const loggedInUser = await login(data);
      navigate(getRoleDashboardPath(loggedInUser.role), { replace: true });
    } catch (error) {
      if (isAxiosError(error)) {
        const detail = error.response?.data?.detail;
        if (typeof detail === "string") {
          setErrorMessage(
            detail.startsWith("No active account found")
              ? "Email ou palavra-passe incorrectos."
              : detail,
          );
        } else if (!error.response) {
          setErrorMessage("Não foi possível contactar o servidor. Tente novamente.");
        } else {
          setErrorMessage("Não foi possível iniciar sessão.");
        }
      } else {
        setErrorMessage("Ocorreu um erro inesperado. Tente novamente.");
      }
    }
  };

  // text-base (16px) evita o zoom automático do iOS ao focar o campo.
  const inputBase =
    "h-12 w-full rounded-2xl border bg-white pl-12 text-base text-ellipsis auth-roomy:h-[52px] text-slate-800 placeholder:text-slate-400 transition focus:ring-[3px] focus:outline-none";
  const inputNormal = "border-slate-200 focus:border-[#2563eb] focus:ring-[#2563eb]/10";
  const inputError = "border-red-400 focus:border-red-500 focus:ring-red-500/10";

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 auth-roomy:space-y-6" noValidate>
      <div>
        <h2 className="text-xl font-bold tracking-tight auth-roomy:text-2xl text-slate-900">Acesso seguro</h2>
        <p className="mt-1 text-sm leading-relaxed auth-roomy:mt-1.5 text-slate-500">
          Inicie sessão para aceder ao sistema.
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      )}

      <div className="space-y-4 auth-roomy:space-y-5">
        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block text-[11px] auth-roomy:mb-2 font-bold tracking-[0.12em] text-slate-400 uppercase"
          >
            E-mail
          </label>
          <div className="relative">
            <FieldIcon>
              <IconUser className="h-5 w-5" />
            </FieldIcon>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="nome.apelido@sauvida.gw"
              autoFocus
              aria-invalid={!!errors.email}
              className={`${inputBase} pr-4 ${errors.email ? inputError : inputNormal}`}
              {...register("email")}
            />
          </div>
          {errors.email && (
            <p className="mt-1.5 text-xs text-red-600" role="alert">
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3 auth-roomy:mb-2">
            <label
              htmlFor="password"
              className="text-[11px] font-bold tracking-[0.12em] text-slate-400 uppercase"
            >
              Palavra-passe
            </label>
            <button
              type="button"
              onClick={() => setShowRecoveryHint((v) => !v)}
              aria-expanded={showRecoveryHint}
              className="text-xs font-semibold text-[#2563eb] transition hover:text-[#1d4ed8] focus-ring rounded"
            >
              Esqueceu a palavra-passe?
            </button>
          </div>
          <div className="relative">
            <FieldIcon>
              <IconKey className="h-5 w-5" />
            </FieldIcon>
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="A sua palavra-passe"
              aria-invalid={!!errors.password}
              aria-describedby={capsLock ? "caps-lock-hint" : undefined}
              className={`${inputBase} pr-12 ${errors.password ? inputError : inputNormal}`}
              {...register("password")}
              onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
              onKeyDown={(e) => setCapsLock(e.getModifierState("CapsLock"))}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-lg p-2.5 text-slate-400 transition hover:text-slate-600 focus-ring"
              aria-label={showPassword ? "Ocultar palavra-passe" : "Mostrar palavra-passe"}
            >
              {showPassword ? <IconEyeOff className="h-5 w-5" /> : <IconEye className="h-5 w-5" />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1.5 text-xs text-red-600" role="alert">
              {errors.password.message}
            </p>
          )}
          {capsLock && (
            <p id="caps-lock-hint" className="mt-1.5 text-xs font-medium text-amber-700" role="status">
              Caps Lock está ligado.
            </p>
          )}
          {showRecoveryHint && (
            <p className="mt-2 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-900" role="status">
              Fale com o administrador do sistema: ele define uma palavra-passe nova para si.
            </p>
          )}
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="flex h-12 w-full items-center justify-center gap-2.5 rounded-full auth-roomy:h-[52px] bg-primary-600 text-[15px] font-semibold text-white shadow-lg shadow-primary-600/25 transition hover:bg-primary-700 hover:shadow-primary-600/35 disabled:cursor-not-allowed disabled:opacity-60 focus-ring active:scale-[0.99]"
      >
        {isSubmitting ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            A autenticar...
          </>
        ) : (
          <>
            Autenticar
            <IconLogin className="h-5 w-5" />
          </>
        )}
      </button>
    </form>
  );
}
