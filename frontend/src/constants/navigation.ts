import type { ReactNode } from "react";

import { UI_COPY } from "@/constants/uiCopy";
import type { UserRole } from "@/types/user";
import { getRoleDashboardPath } from "@/utils/roleRouting";

export interface SidebarNavItem {
  to: string;
  label: string;
  icon: ReactNode;
}

export interface SidebarNavSection {
  label: string;
  items: SidebarNavItem[];
}

export type SidebarConfig = {
  main: SidebarNavItem[];
  admin?: SidebarNavSection;
};

type PermissionCheck = (permission: string) => boolean;

export function buildSidebarConfig(
  role: UserRole | undefined,
  hasPermission: PermissionCheck,
  icons: {
    dashboard: ReactNode;
    patients: ReactNode;
    calendar: ReactNode;
    lab: ReactNode;
    billing: ReactNode;
    settings: ReactNode;
    bell: ReactNode;
    reports: ReactNode;
    stock: ReactNode;
    user: ReactNode;
    key: ReactNode;
    eye: ReactNode;
    lock: ReactNode;
  },
): SidebarConfig {
  const dashboardPath = getRoleDashboardPath(role);

  const nav = UI_COPY.nav;

  if (role === "ADMINISTRADOR") {
    return {
      main: [
        { to: dashboardPath, label: nav.dashboard, icon: icons.dashboard },
        { to: "/patients", label: nav.patients, icon: icons.patients },
        { to: "/appointments", label: nav.appointments, icon: icons.calendar },
        { to: "/doctor", label: nav.doctors, icon: icons.user },
        { to: "/laboratory", label: nav.laboratory, icon: icons.lab },
        { to: "/stock", label: nav.pharmacyUrgent, icon: icons.stock },
        { to: "/billing", label: nav.billing, icon: icons.billing },
        { to: "/reports", label: nav.reports, icon: icons.reports },
        { to: "/notifications", label: nav.notifications, icon: icons.bell },
      ],
      admin: {
        label: nav.administration,
        items: [
          { to: "/admin/users", label: nav.users, icon: icons.user },
          { to: "/admin/permissions", label: nav.roles, icon: icons.key },
          { to: "/settings", label: nav.settings, icon: icons.settings },
          { to: "/settings/system", label: nav.monitoring, icon: icons.reports },
          { to: "/admin/audit", label: nav.audit, icon: icons.eye },
          { to: "/settings/backups", label: nav.backups, icon: icons.lock },
          { to: "/settings/feature-flags", label: nav.features, icon: icons.settings },
        ],
      },
    };
  }

  if (role === "DIRECTOR") {
    return {
      main: [
        { to: dashboardPath, label: nav.dashboard, icon: icons.dashboard },
        { to: "/reports", label: nav.reports, icon: icons.reports },
        ...(hasPermission("billing.view")
          ? [{ to: "/billing/invoices", label: nav.billing, icon: icons.billing }]
          : []),
        ...(hasPermission("patients.view")
          ? [{ to: "/patients", label: nav.patients, icon: icons.patients }]
          : []),
        ...(hasPermission("pharmacy.view") || hasPermission("stock.view")
          ? [{ to: "/stock", label: nav.pharmacyUrgent, icon: icons.stock }]
          : []),
      ],
    };
  }

  if (role === "MEDICO") {
    return {
      main: [
        { to: dashboardPath, label: nav.dashboard, icon: icons.dashboard },
        { to: "/appointments", label: nav.todayAppointments, icon: icons.calendar },
        { to: "/patients", label: nav.patients, icon: icons.patients },
        { to: "/consultations", label: nav.clinicalRecords, icon: icons.calendar },
        // Área médica: prescrições, tratamentos, evolução clínica e alta (separadores próprios).
        ...(hasPermission("doctors.prescription")
          ? [{ to: "/doctor", label: nav.doctorArea, icon: icons.patients }]
          : []),
        { to: "/laboratory/results", label: nav.labResultsShort, icon: icons.lab },
        ...(hasPermission("pharmacy.view")
          ? [{ to: "/stock", label: nav.pharmacyUrgent, icon: icons.stock }]
          : []),
        { to: "/consultations/history", label: nav.consultationHistory, icon: icons.calendar },
        { to: "/notifications", label: nav.notifications, icon: icons.bell },
      ],
    };
  }

  if (role === "RECECIONISTA") {
    return {
      main: [
        { to: dashboardPath, label: nav.dashboard, icon: icons.dashboard },
        { to: "/reception/atendimento?passo=1", label: nav.fastReception, icon: icons.patients },
        { to: "/reception/queue", label: nav.queue, icon: icons.patients },
        // Utente só para análises (sem consulta) e exames por cobrar.
        { to: "/reception/lab-walk-in", label: nav.labWalkIn, icon: icons.lab },
        { to: "/reception/lab-orders", label: nav.labOrdersToSettle, icon: icons.lab },
        ...(hasPermission("billing.view")
          ? [{ to: "/billing/invoices", label: nav.billing, icon: icons.billing }]
          : []),
        { to: "/patients", label: nav.patients, icon: icons.patients },
        { to: "/appointments", label: nav.appointmentsSchedule, icon: icons.calendar },
        ...(hasPermission("users.view")
          ? [{ to: "/staff/accounts", label: nav.staffAccounts, icon: icons.user }]
          : []),
      ],
    };
  }

  if (role === "ENFERMEIRO") {
    return {
      main: [
        { to: dashboardPath, label: nav.dashboard, icon: icons.dashboard },
        ...(hasPermission("reception.create")
          ? [{ to: "/nursing/triage", label: nav.checkIn, icon: icons.patients }]
          : []),
        ...(hasPermission("pharmacy.view") || hasPermission("stock.view")
          ? [{ to: "/stock", label: nav.pharmacyUrgent, icon: icons.stock }]
          : []),
        { to: "/patients", label: nav.patients, icon: icons.patients },
      ],
    };
  }

  if (role === "LABORATORIO") {
    return {
      main: [
        { to: dashboardPath, label: nav.dashboard, icon: icons.dashboard },
        { to: "/laboratory/pending", label: nav.pending, icon: icons.lab },
        { to: "/laboratory/today", label: nav.processing ?? "Processamento", icon: icons.lab },
        { to: "/laboratory/collection", label: nav.collection, icon: icons.lab },
        { to: "/laboratory/results", label: nav.results, icon: icons.lab },
        { to: "/notifications", label: nav.notifications, icon: icons.bell },
      ],
    };
  }

  return {
    main: [
      { to: dashboardPath, label: nav.dashboard, icon: icons.dashboard },
      ...(hasPermission("patients.view") ? [{ to: "/patients", label: nav.patients, icon: icons.patients }] : []),
      ...(hasPermission("appointments.view") ? [{ to: "/appointments", label: nav.appointments, icon: icons.calendar }] : []),
      ...(hasPermission("laboratory.view") ? [{ to: "/laboratory", label: nav.laboratory, icon: icons.lab }] : []),
      ...(hasPermission("billing.view") ? [{ to: "/billing", label: nav.billing, icon: icons.billing }] : []),
      ...(hasPermission("pharmacy.view") || hasPermission("stock.view")
        ? [{ to: "/stock", label: nav.pharmacyUrgent, icon: icons.stock }]
        : []),
      ...(hasPermission("finance.view") && dashboardPath !== "/finance" ? [{ to: "/finance", label: nav.finance, icon: icons.billing }] : []),
      ...(hasPermission("reports.view") ? [{ to: "/reports", label: nav.reports, icon: icons.reports }] : []),
      ...(hasPermission("notifications.view") ? [{ to: "/notifications", label: nav.notifications, icon: icons.bell }] : []),
    ],
  };
}
