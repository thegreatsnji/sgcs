import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  ActionLink,
  DashboardHeader,
  Panel,
  RowsSkeleton,
  TextLink,
} from "@/components/dashboards/DashboardKit";
import { Button } from "@/design-system";
import { ReceptionAtendimentoStepper } from "@/features/reception/components/ReceptionAtendimentoStepper";
import { ReceptionDoctorNotifyPanel } from "@/features/reception/components/ReceptionDoctorNotifyPanel";
import { PatientSearchSelect } from "@/features/reception/components/PatientSearchSelect";
import { SendToTriagePanel } from "@/features/reception/components/SendToTriagePanel";
import { TriageCheckInWizard } from "@/features/reception/components/TriageCheckInWizard";
import {
  encodeAtendimentoReturn,
  parseAtendimentoStep,
  type ReceptionAtendimentoStepId,
} from "@/features/reception/constants/atendimentoSteps";
import { usePermissions } from "@/hooks/usePermissions";
import { useReceptionHotkeys } from "@/hooks/useReceptionHotkeys";
import { formatCurrency } from "@/features/billing/utils/formatBilling";
import { useReceptionPaymentReady } from "@/features/reception/hooks/useReceptionPaymentReady";
import { patientsService } from "@/services/patients";
import type { PatientListItem } from "@/types/patient";
import type { CheckInResponse } from "@/types/reception";
import { VISIT_PURPOSE_LABELS, type VisitPurpose } from "@/features/reception/constants/visitPurpose";

export function ReceptionWorkflowPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();

  const step = parseAtendimentoStep(searchParams.get("passo"));
  const patientIdParam = Number(searchParams.get("paciente")) || null;
  const queueIdParam = Number(searchParams.get("fila")) || null;

  const [selected, setSelected] = useState<PatientListItem | null>(null);
  const [queueEntryId, setQueueEntryId] = useState<number | null>(queueIdParam);
  const visitPurpose: VisitPurpose = searchParams.get("tipo") === "CONTROLE" ? "CONTROLE" : "CONSULTA";

  const patientId = selected?.id ?? patientIdParam;
  const displayName = selected?.full_name ?? "Utente";

  const { isPaymentReady, partialInvoice, paidInvoice, isLoading: paymentGateLoading } = useReceptionPaymentReady(
    patientId,
  );

  const { data: patientFromUrl } = useQuery({
    queryKey: ["patient-atendimento", patientIdParam],
    queryFn: () => patientsService.get(patientIdParam!),
    enabled: !!patientIdParam && !selected,
  });

  useEffect(() => {
    if (!patientFromUrl || selected) return;
    setSelected({
      id: patientFromUrl.id,
      full_name: patientFromUrl.full_name,
      first_name: patientFromUrl.first_name,
      last_name: patientFromUrl.last_name,
      patient_number: patientFromUrl.patient_number,
      phone: patientFromUrl.phone ?? null,
      birth_date: patientFromUrl.birth_date,
      gender: patientFromUrl.gender,
      is_active: patientFromUrl.is_active,
      created_at: patientFromUrl.created_at,
      updated_at: patientFromUrl.updated_at,
    });
  }, [patientFromUrl, selected]);

  useEffect(() => {
    if (queueIdParam) setQueueEntryId(queueIdParam);
  }, [queueIdParam]);

  const maxReachable = useMemo((): ReceptionAtendimentoStepId => {
    if (!patientId) return 1;
    if (!queueEntryId) return 2;
    if (isPaymentReady) return 4;
    return 3;
  }, [patientId, queueEntryId, isPaymentReady]);

  const goToStep = useCallback(
    (passo: ReceptionAtendimentoStepId) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set("passo", String(passo));
        if (patientId) next.set("paciente", String(patientId));
        if (queueEntryId) next.set("fila", String(queueEntryId));
        return next;
      });
    },
    [patientId, queueEntryId, setSearchParams],
  );

  useEffect(() => {
    if (step !== 4 || paymentGateLoading || isPaymentReady || !patientId) return;
    goToStep(3);
  }, [step, paymentGateLoading, isPaymentReady, patientId, goToStep]);

  /** Já pago: saltar o ecrã intermédio e ir directamente escolher o médico. */
  useEffect(() => {
    if (step !== 3 || paymentGateLoading || !isPaymentReady || !patientId) return;
    goToStep(4);
  }, [step, paymentGateLoading, isPaymentReady, patientId, goToStep]);

  const returnAfterPay = encodeAtendimentoReturn({
    passo: 4,
    paciente: patientId,
    queue: queueEntryId,
  });

  useReceptionHotkeys(true, {
    onRefresh: () => {
      void queryClient.invalidateQueries({ queryKey: ["reception-dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["reception-queue"] });
      void queryClient.invalidateQueries({ queryKey: ["billing-receipts"] });
      void queryClient.invalidateQueries({ queryKey: ["billing-invoices"] });
    },
    onCancel: () => {
      setSelected(null);
      setQueueEntryId(null);
      void navigate("/dashboard/reception");
    },
  });

  function onPatientChange(id: number | null) {
    if (!id) {
      setSelected(null);
      setSearchParams({ passo: "1" });
    }
  }

  function onPatientSelect(patient: PatientListItem | null) {
    // A entrada na fila pertence ao utente anterior: não pode passar para o novo.
    if (patient && patient.id !== patientId) setQueueEntryId(null);
    setSelected(patient);
    if (patient) {
      setSearchParams({
        passo: "2",
        paciente: String(patient.id),
      });
    }
  }

  function onTriageComplete(result: CheckInResponse) {
    setQueueEntryId(result.queue_entry.id);
    const purpose = result.check_in.visit_purpose;
    setSearchParams({
      passo: "3",
      paciente: String(result.check_in.patient.id),
      fila: String(result.queue_entry.id),
      tipo: purpose === "CONTROLE" ? "CONTROLE" : "CONSULTA",
    });
    void queryClient.invalidateQueries({ queryKey: ["reception-dashboard"] });
  }

  function startNew() {
    setSelected(null);
    setQueueEntryId(null);
    setSearchParams({ passo: "1" });
  }

  const patientSummary = selected
    ? {
        id: selected.id,
        full_name: selected.full_name,
        patient_number: selected.patient_number,
        phone: selected.phone ?? null,
        birth_date: selected.birth_date ?? null,
      }
    : null;

  const invoiceNewUrl =
    patientId &&
    `/billing/invoices/new?paciente=${patientId}&pagar=1&tipo=${visitPurpose}&retorno=${returnAfterPay}`;

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      <DashboardHeader
        title="Atendimento"
        subtitle={
          step > 1 && selected
            ? `${selected.full_name} · ${selected.patient_number}`
            : "Triagem, pagamento e encaminhamento para o médico"
        }
        actions={<ActionLink to="/dashboard/reception">Voltar ao painel</ActionLink>}
      />

      <ReceptionAtendimentoStepper
        current={step}
        maxReachable={maxReachable}
        onStepClick={(s) => {
          if (s === 1 || (patientId && s <= maxReachable)) goToStep(s);
        }}
      />

      {step === 1 && (
        <Panel title="Identificar utente" description="Pesquise por nome, telefone ou n.º de processo.">
          <div className="p-5">
            <PatientSearchSelect
              value={patientId}
              onChange={onPatientChange}
              onSelectPatient={onPatientSelect}
            />
          </div>
          <div className="flex flex-col gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-text-muted">Utente ainda sem processo? Crie a ficha completa.</p>
            <ActionLink to={`/patients/new?retorno=${encodeAtendimentoReturn({ passo: 1 })}`}>
              Registar novo utente
            </ActionLink>
          </div>
        </Panel>
      )}

      {step > 1 && !patientId && (
        <Panel title="Nenhum utente seleccionado">
          <div className="space-y-4 p-5">
            <p className="text-sm text-text-muted">
              Escolha o utente para iniciar. Se já fez a triagem, abra a fila e escolha «Continuar».
            </p>
            <Button type="button" onClick={() => goToStep(1)}>
              Escolher utente
            </Button>
          </div>
        </Panel>
      )}

      {step === 2 && patientId && !queueEntryId && hasPermission("reception.edit") && (
        <SendToTriagePanel key={patientId} patientId={patientId} />
      )}

      {step === 2 && patientId && (
        <TriageCheckInWizard
          key={patientSummary?.id ?? "a-carregar"}
          initialPatientId={patientId}
          initialPatientSummary={patientSummary}
          hideProgressNav
          onChangePatient={() => goToStep(1)}
          onCheckInSuccess={onTriageComplete}
        />
      )}

      {step === 3 && patientId && (
        <Panel
          title="Pagamento e recibo"
          description="O utente paga o valor total antes da consulta. O recibo abre após confirmar o pagamento."
        >
          <div className="space-y-5 p-5">
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-text-muted">Utente</dt>
                <dd className="mt-0.5 text-sm font-medium text-text">{displayName}</dd>
              </div>
              <div>
                <dt className="text-sm text-text-muted">Tipo de atendimento</dt>
                <dd className="mt-0.5 text-sm font-medium text-text">{VISIT_PURPOSE_LABELS[visitPurpose]}</dd>
              </div>
            </dl>

            {partialInvoice && !isPaymentReady ? (
              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-950/30"
                role="alert"
              >
                <div>
                  <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                    Pagamento incompleto
                  </p>
                  <p className="mt-0.5 text-sm text-amber-900 dark:text-amber-100">
                    Fatura {partialInvoice.numero}: pago {formatCurrency(partialInvoice.total_pago)} de{" "}
                    {formatCurrency(partialInvoice.total)}.
                  </p>
                </div>
                <ActionLink
                  to={`/billing/invoices/${partialInvoice.id}?pagar=1&retorno=${returnAfterPay}`}
                  variant="primary"
                >
                  Completar pagamento
                </ActionLink>
              </div>
            ) : null}

            <p className="text-sm text-text-muted">
              Se precisar de reduzir o preço, faça-o na fatura e indique o motivo.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 border-t border-border px-5 py-4">
            <Button type="button" variant="secondary" onClick={() => goToStep(2)}>
              Voltar à triagem
            </Button>
            {invoiceNewUrl ? (
              <ActionLink to={invoiceNewUrl} variant={partialInvoice ? "secondary" : "primary"}>
                Criar fatura e cobrar
              </ActionLink>
            ) : null}
          </div>
        </Panel>
      )}

      {step === 4 && patientId && !isPaymentReady && (
        <Panel title="A verificar o pagamento…">
          <RowsSkeleton />
        </Panel>
      )}

      {step === 4 && patientId && isPaymentReady && (
        <>
          <ReceptionDoctorNotifyPanel
            key={`${patientId}-${queueEntryId}`}
            queueEntryId={queueEntryId}
            patientId={patientId}
            patientName={displayName}
            paidFirst
            paymentConfirmed
          />
          <Panel
            title="Concluir atendimento"
            description="Depois de encaminhado, o utente aguarda a chamada para consulta."
          >
            <div className="flex flex-wrap items-center gap-3 p-5">
              <Button type="button" onClick={startNew}>
                Novo atendimento
              </Button>
              <ActionLink to="/reception/queue">Abrir fila</ActionLink>
              {paidInvoice ? (
                <TextLink to={`/billing/invoices/${paidInvoice.id}`}>Ver fatura {paidInvoice.numero}</TextLink>
              ) : null}
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
