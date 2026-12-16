import { memo, useCallback, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import { IconKey, IconLogout, IconMenu, IconMoon, IconSearch, IconSun, IconUser } from "@/components/icons";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { Avatar } from "@/design-system";
import { useDismiss } from "@/hooks/useDismiss";
import { usePermissions } from "@/hooks/usePermissions";

import { ROLE_LABELS } from "@/constants/roles";

interface TopHeaderProps {
  onMenuClick: () => void;
}

function TopHeaderComponent({ onMenuClick }: TopHeaderProps) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { hasPermission } = usePermissions();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const closeProfile = useCallback(() => setProfileOpen(false), []);
  useDismiss(profileRef, profileOpen, closeProfile);
  const [search, setSearch] = useState("");

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    const term = search.trim();
    if (!term) return;
    // Vai no estado da navegação, não no URL, para o nome do utente não ficar no histórico do browser.
    navigate("/patients", { state: { search: term } });
    setSearch("");
  };

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur-md">
      <div className="flex h-16 items-center gap-4 px-4 lg:px-8">
        <button
          type="button"
          onClick={onMenuClick}
          className="rounded-xl p-2 text-text-muted transition hover:bg-surface-muted lg:hidden focus-ring"
          aria-label="Abrir menu"
        >
          <IconMenu />
        </button>

        {hasPermission("patients.view") && (
          <form role="search" onSubmit={handleSearch} className="relative hidden max-w-xl flex-1 md:block">
            <IconSearch className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              enterKeyHint="search"
              placeholder="Procurar paciente por nome, telefone ou n.º de processo"
              className="h-10 w-full rounded-lg border border-border bg-surface-muted pr-4 pl-11 text-sm text-ellipsis text-text placeholder:text-text-muted transition focus:border-primary-300 focus:bg-surface focus:ring-2 focus:ring-primary-100 focus:outline-none dark:focus:ring-primary-900"
              aria-label="Procurar pacientes"
            />
          </form>
        )}

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <NotificationBell />

          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-lg p-2.5 text-text-muted transition hover:bg-surface-muted focus-ring"
            aria-label={theme === "light" ? "Activar modo escuro" : "Activar modo claro"}
            title={theme === "light" ? "Modo escuro" : "Modo claro"}
          >
            {theme === "light" ? <IconMoon /> : <IconSun />}
          </button>

          {user && (
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="flex items-center gap-3 rounded-lg py-1.5 pr-3 pl-1.5 transition hover:bg-surface-muted focus-ring"
                aria-expanded={profileOpen}
                aria-haspopup="menu"
              >
                <Avatar name={user.full_name} size="sm" />
                <div className="hidden text-left sm:block">
                  <p className="max-w-[140px] truncate text-sm font-semibold text-text">{user.full_name}</p>
                  <p className="text-xs text-text-muted">{ROLE_LABELS[user.role] ?? user.role}</p>
                </div>
              </button>

              {profileOpen && (
                <>
                  <div
                    role="menu"
                    className="absolute right-0 z-50 mt-2 w-56 rounded-2xl border border-border bg-surface-elevated py-2 shadow-xl"
                  >
                    <Link
                      to="/profile"
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-text hover:bg-surface-muted"
                      onClick={() => setProfileOpen(false)}
                    >
                      <IconUser className="h-4 w-4" />
                      Meu perfil
                    </Link>
                    <Link
                      to="/alterar-palavra-passe"
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-text hover:bg-surface-muted"
                      onClick={() => setProfileOpen(false)}
                    >
                      <IconKey className="h-4 w-4" />
                      Alterar palavra-passe
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileOpen(false);
                        toggleTheme();
                      }}
                      className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-text hover:bg-surface-muted"
                    >
                      {theme === "light" ? "Modo escuro" : "Modo claro"}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void logout()}
                      className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                    >
                      <IconLogout className="h-4 w-4" />
                      Terminar sessão
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export const TopHeader = memo(TopHeaderComponent);
