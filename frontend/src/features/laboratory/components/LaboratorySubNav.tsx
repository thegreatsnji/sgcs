import { PillSubNav } from "@/components/layout/PillSubNav";
import { usePermissions } from "@/hooks/usePermissions";

const tabs = [
  { to: "/laboratory", label: "Painel", end: true },
  { to: "/laboratory/pending", label: "Pendentes" },
  { to: "/laboratory/today", label: "Processamento" },
  { to: "/laboratory/collection", label: "Colheitas" },
  { to: "/laboratory/results", label: "Resultados" },
  { to: "/laboratory/results/history", label: "Histórico" },
];

export function LaboratorySubNav() {
  // Separadores de trabalho do laboratório: quem só consulta resultados não os vê.
  const { hasPermission } = usePermissions();
  if (!hasPermission("laboratory.view")) return null;
  return <PillSubNav tabs={tabs} ariaLabel="Navegação do laboratório" />;
}
