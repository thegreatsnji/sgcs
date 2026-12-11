import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";

import {
  DashboardHeader,
  DashboardPage,
  GridSkeleton,
  MetricGrid,
  Panel,
  TextLink,
} from "@/components/dashboards/DashboardKit";
import { toneIf } from "@/components/dashboards/metrics";
import { ErrorState, Table } from "@/design-system";
import { BillingSubNav } from "@/features/billing/components/BillingSubNav";
import { FATURA_ESTADO_LABEL, formatCurrency } from "@/features/billing/utils/formatBilling";
import { PatientScopeNotice } from "@/features/patients/components/PatientScopeNotice";
import { PatientSearchSelect } from "@/features/reception/components/PatientSearchSelect";
import { billingService } from "@/services/billing/billing.service";
import type { FaturaEstado, PatientFinancialHistory } from "@/types/billing";
import { formatDisplayDateTime } from "@/utils/date";

export function PatientHistoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const patientId = Number(searchParams.get("paciente")) || null;

  return (
    <DashboardPage>
      <DashboardHeader title="Histórico financeiro" subtitle="Faturas e pagamentos de um paciente" />
      <BillingSubNav />
      {patientId ? (
        <>
          <PatientScopeNotice
            patientId={patientId}
            allTo="/billing/history"
            allLabel="Escolher outro paciente"
          />
          <FinancialHistory patientId={patientId} />
        </>
      ) : (
        <Panel title="Escolher paciente">
          <div className="p-5">
            <PatientSearchSelect
              value={null}
              onSelectPatient={(patient) => {
                if (patient) setSearchParams({ paciente: String(patient.id) });
              }}
            />
          </div>
        </Panel>
      )}
    </DashboardPage>
  );
}

function FinancialHistory({ patientId }: { patientId: number }) {
  const { data, isError, refetch } = useQuery({
    queryKey: ["billing-patient-history", patientId],
    queryFn: () => billingService.getPatientHistory(patientId),
    // Valores de dinheiro: confirmar sempre ao abrir.
    staleTime: 0,
  });

  if (isError && !data) {
    return (
      <ErrorState message="Não foi possível carregar o histórico financeiro." onRetry={() => void refetch()} />
    );
  }

  return (
    <>
      <Panel title="Resumo">
        {data ? (
          <MetricGrid
            columns={3}
            metrics={[
              { label: "Total faturado", value: formatCurrency(data.resumo.total_faturado) },
              { label: "Total pago", value: formatCurrency(data.resumo.total_pago) },
              {
                label: "Saldo por pagar",
                value: formatCurrency(data.resumo.saldo),
                tone: toneIf(Number(data.resumo.saldo), "warning"),
              },
            ]}
          />
        ) : (
          <GridSkeleton columns={3} />
        )}
      </Panel>

      {data ? (
        <Panel title="Faturas">
          <Table<PatientFinancialHistory["faturas"][number]>
            flush
            data={data.faturas}
            getRowKey={(row) => row.id}
            emptyMessage="Este paciente ainda não tem faturas."
            columns={[
              {
                key: "numero",
                header: "Fatura",
                render: (row) => <TextLink to={`/billing/invoices/${row.id}`}>{row.numero}</TextLink>,
              },
              {
                key: "emitida_em",
                header: "Data",
                render: (row) => (
                  <span className="whitespace-nowrap tabular-nums">{formatDisplayDateTime(row.emitida_em)}</span>
                ),
              },
              {
                key: "estado",
                header: "Estado",
                render: (row) => FATURA_ESTADO_LABEL[row.estado as FaturaEstado] ?? row.estado,
              },
              {
                key: "total",
                header: "Total",
                render: (row) => (
                  <span className="whitespace-nowrap tabular-nums">{formatCurrency(row.total)}</span>
                ),
              },
            ]}
          />
        </Panel>
      ) : null}

      {data && data.recibos.length > 0 ? (
        <Panel title="Recibos">
          <Table<PatientFinancialHistory["recibos"][number]>
            flush
            data={data.recibos}
            getRowKey={(row) => row.id}
            columns={[
              {
                key: "numero",
                header: "Recibo",
                render: (row) => <TextLink to={`/billing/receipts/${row.id}`}>{row.numero}</TextLink>,
              },
              {
                key: "emitido_em",
                header: "Data",
                render: (row) => (
                  <span className="whitespace-nowrap tabular-nums">{formatDisplayDateTime(row.emitido_em)}</span>
                ),
              },
              { key: "fatura_numero", header: "Fatura" },
              {
                key: "valor",
                header: "Valor",
                render: (row) => (
                  <span className="whitespace-nowrap tabular-nums">{formatCurrency(row.valor)}</span>
                ),
              },
            ]}
          />
        </Panel>
      ) : null}
    </>
  );
}
