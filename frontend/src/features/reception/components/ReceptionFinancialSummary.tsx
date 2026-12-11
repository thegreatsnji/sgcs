import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { DisplayDateInput } from "@/components/forms/DisplayDateInput";
import {
  GridSkeleton,
  MetricGrid,
  Panel,
  PanelNote,
  SegmentedControl,
} from "@/components/dashboards/DashboardKit";
import { toneIf } from "@/components/dashboards/metrics";
import { Button, CurrencyDisplay, ErrorState } from "@/design-system";
import { usePermissions } from "@/hooks/usePermissions";
import { billingService } from "@/services/billing/billing.service";
import type { OperationalBillingSummary, OperationalPeriod } from "@/types/billing";
import { displayDateToApi, apiDateToDisplay, isValidDisplayDate } from "@/utils/date";

const PERIOD_OPTIONS: { id: OperationalPeriod; label: string }[] = [
  { id: "hoje", label: "Hoje" },
  { id: "semana", label: "Esta semana" },
  { id: "mes", label: "Este mês" },
  { id: "personalizado", label: "Personalizado" },
];

export function ReceptionFinancialSummary() {
  const { hasPermission } = usePermissions();
  const canView = hasPermission("billing.view");

  const [periodo, setPeriodo] = useState<OperationalPeriod>("hoje");
  const [deDisplay, setDeDisplay] = useState("");
  const [ateDisplay, setAteDisplay] = useState("");
  const [appliedCustom, setAppliedCustom] = useState<{ de: string; ate: string } | null>(null);

  const queryParams = useMemo(() => {
    if (periodo !== "personalizado") {
      return { periodo };
    }
    if (!appliedCustom) return null;
    return {
      periodo: "personalizado" as const,
      data_inicio: appliedCustom.de,
      data_fim: appliedCustom.ate,
    };
  }, [periodo, appliedCustom]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["billing-resumo-operacional", queryParams],
    queryFn: () => billingService.getOperationalSummary(queryParams!),
    enabled: canView && queryParams != null,
  });

  if (!canView) return null;

  const customReady =
    isValidDisplayDate(deDisplay) &&
    isValidDisplayDate(ateDisplay) &&
    displayDateToApi(deDisplay) <= displayDateToApi(ateDisplay);

  function applyCustom() {
    if (!customReady) return;
    setAppliedCustom({
      de: displayDateToApi(deDisplay),
      ate: displayDateToApi(ateDisplay),
    });
  }

  function selectPeriod(next: OperationalPeriod) {
    setPeriodo(next);
    if (next !== "personalizado") {
      setAppliedCustom(null);
    }
  }

  return (
    <Panel
      title="Resumo financeiro"
      description={data ? periodLabel(data) : "Totais do balcão no período seleccionado."}
      links={[{ to: "/billing/invoices", label: "Ver faturação" }]}
    >
      <div className="space-y-4 border-b border-border px-5 py-4">
        <SegmentedControl label="Período" options={PERIOD_OPTIONS} value={periodo} onChange={selectPeriod} />

        {periodo === "personalizado" && (
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="sm:w-52">
              <DisplayDateInput label="De" value={deDisplay} onValueChange={setDeDisplay} />
            </div>
            <div className="sm:w-52">
              <DisplayDateInput label="Até" value={ateDisplay} onValueChange={setAteDisplay} />
            </div>
            <Button type="button" variant="primary" disabled={!customReady} onClick={applyCustom}>
              Aplicar
            </Button>
          </div>
        )}
      </div>

      {periodo === "personalizado" && !appliedCustom ? (
        <PanelNote>Indique as datas e prima Aplicar.</PanelNote>
      ) : isLoading ? (
        <GridSkeleton columns={5} />
      ) : isError ? (
        <div className="p-5">
          <ErrorState message="Não foi possível carregar o resumo financeiro." onRetry={() => void refetch()} />
        </div>
      ) : data ? (
        <MetricGrid
          columns={5}
          metrics={[
            { label: "Total faturado", value: <CurrencyDisplay value={data.total_faturado} /> },
            { label: "Total recebido", value: <CurrencyDisplay value={data.total_recebido} /> },
            {
              label: "Saldo pendente",
              value: <CurrencyDisplay value={data.saldo_pendente} />,
              tone: toneIf(Number(data.saldo_pendente), "warning"),
            },
            { label: "Reduções", value: <CurrencyDisplay value={data.total_reducoes} /> },
            { label: "Pagamentos", value: data.numero_pagamentos },
          ]}
        />
      ) : null}
    </Panel>
  );
}

function periodLabel(data: OperationalBillingSummary): string {
  const inicio = apiDateToDisplay(data.periodo.data_inicio);
  const fim = apiDateToDisplay(data.periodo.data_fim);
  return inicio === fim ? inicio : `${inicio} a ${fim}`;
}
