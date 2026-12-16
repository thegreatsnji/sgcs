import { memo, useMemo } from "react";
import { Link, useLocation } from "react-router-dom";

import {
  BrandSymbol,
  IconBell,
  IconBilling,
  IconCalendar,
  IconChevronLeft,
  IconDashboard,
  IconEye,
  IconKey,
  IconLab,
  IconLock,
  IconLogout,
  IconPatients,
  IconReports,
  IconSettings,
  IconStock,
  IconUser,
} from "@/components/icons";
import { buildSidebarConfig } from "@/constants/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";

interface AppSidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

function AppSidebarComponent({ collapsed, onToggle }: AppSidebarProps) {
  const { user, logout } = useAuth();
  const { hasPermission } = usePermissions();
  const { pathname } = useLocation();

  const icons = useMemo(
    () => ({
      dashboard: <IconDashboard />,
      patients: <IconPatients />,
      calendar: <IconCalendar />,
      lab: <IconLab />,
      billing: <IconBilling />,
      settings: <IconSettings />,
      bell: <IconBell />,
      reports: <IconReports />,
      stock: <IconStock />,
      user: <IconUser />,
      key: <IconKey />,
      eye: <IconEye />,
      lock: <IconLock className="h-5 w-5" />,
    }),
    [],
  );

  const sidebar = useMemo(
    () => buildSidebarConfig(user?.role, hasPermission, icons),
    [hasPermission, icons, user?.role],
  );

  // Só um item marcado: o mais específico (ex.: «Histórico» e não também «Registos clínicos»).
  const activeTo = [...sidebar.main, ...(sidebar.admin?.items ?? [])]
    .flatMap((item) => [item.to.split("?")[0], ...(item.also ?? [])].map((path) => ({ to: item.to, path })))
    .filter(({ path }) => pathname === path || pathname.startsWith(`${path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0]?.to;

  const linkClass = (isActive: boolean) =>
    `group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-ring ${
      isActive
        ? "bg-primary-50 font-semibold text-primary-700 dark:text-primary-300"
        : "text-text-muted hover:bg-surface-muted hover:text-text"
    } ${collapsed ? "justify-center px-2" : ""}`;

  return (
    <aside
      className={`flex h-full flex-col border-r border-border bg-surface transition-all duration-300 ${
        collapsed ? "w-[72px]" : "w-64"
      }`}
      aria-label="Navegação principal"
    >
      <div className={`flex items-center h-16 shrink-0 gap-3 border-b border-border px-4 ${collapsed ? "justify-center" : ""}`}>
        <BrandSymbol className="h-10 w-10 shrink-0" />
        {!collapsed && (
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-text">SauVida</p>
            <p className="truncate text-[10px] font-semibold tracking-widest text-primary-600 uppercase dark:text-primary-400">
              SGCS 2026
            </p>
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {sidebar.main.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={linkClass(item.to === activeTo)}
            aria-current={item.to === activeTo ? "page" : undefined}
            title={collapsed ? item.label : undefined}
          >
            <span className="shrink-0">{item.icon}</span>
            {!collapsed && <span>{item.label}</span>}
          </Link>
        ))}

        {sidebar.admin && !collapsed && (
          <div className="pt-4">
            <p className="px-3 pb-2 text-[10px] font-semibold tracking-widest text-text-muted uppercase">
              {sidebar.admin.label}
            </p>
            <div className="space-y-1">
              {sidebar.admin.items.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={linkClass(item.to === activeTo)}
                  aria-current={item.to === activeTo ? "page" : undefined}
                  title={item.label}
                >
                  <span className="shrink-0">{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </nav>

      <div className="space-y-1 border-t border-border-subtle p-3">
        {!collapsed && (
          <p className="px-3 pt-1 text-[10px] leading-relaxed font-medium tracking-wide text-text-muted uppercase">
            Fé que inspira, cuidado que transforma
          </p>
        )}

        <button
          type="button"
          onClick={() => void logout()}
          className={`flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 transition hover:bg-red-50 focus-ring dark:text-red-400 dark:hover:bg-red-950/40 ${
            collapsed ? "justify-center" : ""
          }`}
          aria-label="Terminar sessão"
          title="Terminar sessão"
        >
          <IconLogout className="h-5 w-5 shrink-0" />
          {!collapsed && <span>Terminar sessão</span>}
        </button>

        <button
          type="button"
          onClick={onToggle}
          className={`mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-text-muted transition hover:bg-surface-muted focus-ring ${
            collapsed ? "justify-center" : ""
          }`}
          aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
        >
          <IconChevronLeft className={`h-5 w-5 shrink-0 transition ${collapsed ? "rotate-180" : ""}`} />
          {!collapsed && <span>Recolher</span>}
        </button>
      </div>
    </aside>
  );
}

export const AppSidebar = memo(AppSidebarComponent);
