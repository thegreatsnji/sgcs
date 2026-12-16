import { PasswordChangeCard } from "@/features/users/components/PasswordChangeCard";

/** Página própria para mudar a palavra-passe (menu do nome → «Alterar palavra-passe»). */
export function ChangePasswordPage() {
  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-text">Alterar palavra-passe</h2>
        <p className="mt-1 text-sm text-text-muted">
          Escreva a palavra-passe que usa agora e a nova duas vezes. Depois, use a nova para entrar.
        </p>
      </div>
      <PasswordChangeCard columns={1} />
    </div>
  );
}
