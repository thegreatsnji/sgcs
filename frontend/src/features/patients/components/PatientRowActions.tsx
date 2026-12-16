import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";

import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";
import type { PatientListItem } from "@/types/patient";

const ITEM = "block w-full px-4 py-2.5 text-left text-sm hover:bg-surface-muted focus-visible:bg-surface-muted";
/** Altura do menu com todas as opções; serve para decidir se abre para cima. */
const MENU_HEIGHT = 230;

interface PatientRowActionsProps {
  patient: PatientListItem;
  onDeactivate: (patient: PatientListItem) => void;
  onActivate: (id: number) => void;
  onDelete: (patient: PatientListItem) => void;
}

function PatientRowActionsComponent({ patient, onDeactivate, onActivate, onDelete }: PatientRowActionsProps) {
  const { hasPermission } = usePermissions();
  const { user } = useAuth();
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const open = position !== null;
  const close = () => setPosition(null);

  useEffect(() => {
    if (!open) return;
    const handleClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) close();
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close();
      buttonRef.current?.focus();
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  function toggle() {
    if (open || !buttonRef.current) {
      close();
      return;
    }
    const rect = buttonRef.current.getBoundingClientRect();
    const right = document.documentElement.clientWidth - rect.right;
    const opensUp = window.innerHeight - rect.bottom < MENU_HEIGHT && rect.top > MENU_HEIGHT;
    setPosition(opensUp ? { right, bottom: window.innerHeight - rect.top + 4 } : { right, top: rect.bottom + 4 });
  }

  // Mesma regra do separador «Alertas clínicos» na ficha do paciente.
  const canSeeClinical = hasPermission("appointments.clinical") && user?.role !== "ENFERMEIRO";

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-surface-muted hover:text-text focus-ring"
        aria-label={`Acções para ${patient.full_name}`}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20" aria-hidden>
          <path d="M10 6a2 2 0 110-4 2 2 0 010 4zm0 4a2 2 0 110-4 2 2 0 010 4zm0 4a2 2 0 110-4 2 2 0 010 4z" />
        </svg>
      </button>

      {/* Fora da tabela, que corta tudo o que passe dos seus limites. */}
      {open
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              style={position}
              className="fixed z-40 w-48 overflow-hidden rounded-lg border border-border bg-surface-elevated py-1 text-text shadow-lg"
            >
              <Link to={`/patients/${patient.id}`} role="menuitem" className={ITEM} onClick={close}>
                Ver ficha
              </Link>
              {hasPermission("patients.edit") ? (
                <Link to={`/patients/${patient.id}/edit`} role="menuitem" className={ITEM} onClick={close}>
                  Editar
                </Link>
              ) : null}
              {canSeeClinical ? (
                <Link to={`/patients/${patient.id}/clinical`} role="menuitem" className={ITEM} onClick={close}>
                  Alertas clínicos
                </Link>
              ) : null}
              {patient.is_active && hasPermission("patients.delete") ? (
                <button
                  type="button"
                  role="menuitem"
                  className={`${ITEM} border-t border-border`}
                  onClick={() => {
                    close();
                    onDeactivate(patient);
                  }}
                >
                  Desactivar
                </button>
              ) : null}
              {!patient.is_active && hasPermission("patients.edit") ? (
                <button
                  type="button"
                  role="menuitem"
                  className={`${ITEM} border-t border-border`}
                  onClick={() => {
                    close();
                    onActivate(patient.id);
                  }}
                >
                  Activar
                </button>
              ) : null}
              {hasPermission("patients.delete") ? (
                <button
                  type="button"
                  role="menuitem"
                  className={`${ITEM} text-red-700 dark:text-red-400`}
                  onClick={() => {
                    close();
                    onDelete(patient);
                  }}
                >
                  Eliminar
                </button>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export const PatientRowActions = memo(PatientRowActionsComponent);
