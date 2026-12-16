import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/design-system";
import { passwordFormSchema } from "@/schemas/userSchema";
import { usersService } from "@/services/users";
import { getApiErrorMessage, getApiFieldErrors } from "@/utils/api-error";

/**
 * Alterar a própria palavra-passe — qualquer utilizador autenticado.
 * Usado em «Meu perfil» e na página «Alterar palavra-passe» (menu do nome, canto superior direito).
 */
export function PasswordChangeCard({ columns = 3 }: { columns?: 1 | 3 }) {
  const { showToast } = useToast();

  const passwordForm = useForm({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: {
      old_password: "",
      new_password: "",
      new_password_confirm: "",
    },
  });

  const changePassword = useMutation({
    mutationFn: usersService.changePassword,
    onSuccess: () => {
      passwordForm.reset();
      showToast("Palavra-passe alterada. Use a nova no próximo início de sessão.", "success");
    },
    onError: (error) => {
      const fieldErrors = getApiFieldErrors(error);
      for (const key of ["old_password", "new_password", "new_password_confirm"] as const) {
        if (fieldErrors[key]) passwordForm.setError(key, { type: "server", message: fieldErrors[key] });
      }
      showToast(getApiErrorMessage(error, "Não foi possível alterar a palavra-passe."), "error");
    },
  });

  const grid = columns === 3 ? "grid gap-4 md:grid-cols-3" : "grid gap-4";
  const span = columns === 3 ? "md:col-span-3" : "";

  return (
    <Card title="Alterar Palavra-passe">
      <form
        onSubmit={passwordForm.handleSubmit((data) => changePassword.mutate(data))}
        className={grid}
      >
        <p className={`text-sm text-text-muted ${span}`}>
          Mínimo 8 caracteres. Não use só números, nem o seu nome ou e-mail, nem uma palavra-passe comum.
        </p>
        <Input
          label="Palavra-passe actual"
          type="password"
          autoComplete="current-password"
          error={passwordForm.formState.errors.old_password?.message}
          {...passwordForm.register("old_password")}
        />
        <Input
          label="Nova palavra-passe"
          type="password"
          autoComplete="new-password"
          error={passwordForm.formState.errors.new_password?.message}
          {...passwordForm.register("new_password")}
        />
        <Input
          label="Confirmar nova palavra-passe"
          type="password"
          autoComplete="new-password"
          error={passwordForm.formState.errors.new_password_confirm?.message}
          {...passwordForm.register("new_password_confirm")}
        />
        <div className={span}>
          <Button type="submit" isLoading={changePassword.isPending}>
            Alterar Palavra-passe
          </Button>
        </div>
      </form>
    </Card>
  );
}
