import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { IconBell } from "@/components/icons";
import { useUnreadNotifications } from "@/features/notifications/hooks/useNotifications";
import { useDismiss } from "@/hooks/useDismiss";
import { notificationsService } from "@/services/notifications/notifications.service";

import { NotificationDropdown } from "./NotificationDropdown";
export function NotificationBell() {
  const [aberto, setAberto] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const fechar = useCallback(() => setAberto(false), []);
  useDismiss(containerRef, aberto, fechar);
  const queryClient = useQueryClient();
  const { data } = useUnreadNotifications();

  const contador = data?.contador ?? 0;
  const notificacoes = data?.notificacoes ?? [];

  const marcarLida = async (id: number) => {
    await notificationsService.markRead(id);
    void queryClient.invalidateQueries({ queryKey: ["notifications-unread"] });
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        aria-expanded={aberto}
        className="relative rounded-lg p-2.5 text-text-muted transition hover:bg-surface-muted focus-ring"
        aria-label="Notificações"
        onClick={() => setAberto((v) => !v)}
      >
        <IconBell />
        {contador > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {contador > 9 ? "9+" : contador}
          </span>
        )}
      </button>
      {aberto && (
        <NotificationDropdown
          notificacoes={notificacoes}
          contador={contador}
          onRead={(id) => void marcarLida(id)}
        />
      )}
    </div>
  );
}
