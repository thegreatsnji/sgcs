import { Link, useLocation } from "react-router-dom";

import { useAuth } from "@/contexts/AuthContext";

const links = [
  { to: "/appointments", label: "Agenda diária", exact: true },
  { to: "/appointments/calendar", label: "Calendário" },
  { to: "/appointments/list", label: "Lista" },
  { to: "/appointments/queue", label: "Fila médica" },
];

export function AppointmentSubNav() {
  const location = useLocation();
  // O médico tem a sua própria fila, com «Iniciar» e o estado do pagamento.
  const isDoctor = useAuth().user?.role === "MEDICO";

  return (
    <nav
      className="flex flex-wrap items-center gap-1 rounded-2xl border border-slate-200/80 bg-surface p-1.5 shadow-sm"
      aria-label="Navegação de consultas"
    >
      {links.map((item) => {
        const link = isDoctor && item.to === "/appointments/queue" ? { ...item, to: "/consultations/queue" } : item;
        const isActive = link.exact
          ? location.pathname === link.to
          : location.pathname.startsWith(link.to);
        return (
          <Link
            key={link.to}
            to={link.to}
            className={`rounded-xl px-4 py-2.5 text-sm font-medium transition focus-ring ${
              isActive
                ? "bg-primary-600 text-white shadow-md shadow-primary-600/20"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
      <Link
        to="/appointments/new"
        className="ml-auto rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-primary-600/20 transition hover:bg-primary-700 focus-ring"
      >
        + Nova consulta
      </Link>
    </nav>
  );
}
