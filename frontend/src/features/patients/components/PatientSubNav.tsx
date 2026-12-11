import { useParams } from "react-router-dom";

import { PillSubNav } from "@/components/layout/PillSubNav";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";

interface TabItem {
  label: string;
  to: string;
  end?: boolean;
  permission?: string;
  /** Papéis que têm a permissão mas não usam este separador. */
  hiddenFor?: string;
}

export function PatientSubNav() {
  const { id } = useParams();
  const { hasPermission } = usePermissions();
  const { user } = useAuth();

  const tabs: TabItem[] = [
    { label: "Resumo", to: `/patients/${id}`, end: true },
    {
      label: "Alertas clínicos",
      to: `/patients/${id}/clinical`,
      permission: "appointments.clinical",
      hiddenFor: "ENFERMEIRO",
    },
    {
      label: "Consultas",
      to: `/appointments/list?paciente=${id}`,
      permission: "appointments.view",
      hiddenFor: "ENFERMEIRO",
    },
    {
      label: "Laboratório",
      to: `/laboratory/results/history?paciente=${id}`,
      permission: "laboratory.results.view",
    },
    {
      label: "Pagamentos",
      to: `/billing/history?paciente=${id}`,
      permission: "billing.view",
      hiddenFor: "MEDICO",
    },
    { label: "Documentos", to: `/patients/${id}/documents` },
    { label: "Histórico", to: `/patients/${id}/history` },
  ];

  return (
    <PillSubNav
      ariaLabel="Secções da ficha do paciente"
      tabs={tabs.filter(
        (tab) => tab.hiddenFor !== user?.role && (!tab.permission || hasPermission(tab.permission)),
      )}
    />
  );
}
