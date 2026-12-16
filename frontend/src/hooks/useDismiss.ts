import { useEffect, type RefObject } from "react";
import { useLocation } from "react-router-dom";

/**
 * Fecha um menu/painel aberto quando se clica fora dele, se carrega em Esc ou se muda de página.
 * O clique fora continua a funcionar (ex.: abrir outro menu com um só clique).
 */
export function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, onClose: () => void) {
  const { pathname } = useLocation();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [ref, open, onClose]);

  // Navegar (ex.: «Ver todas», «Meu perfil») fecha o menu.
  useEffect(() => {
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao mudar de página
  }, [pathname]);
}
