import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { Button, Card, ErrorState, useToast } from "@/design-system";
import { AdendasConsulta } from "@/features/appointments/components/AdendasConsulta";
import { AutoSaveIndicator } from "@/features/appointments/components/AutoSaveIndicator";
import { ConsultationPatientHeader } from "@/features/appointments/components/ConsultationPatientHeader";
import { ConsultationSidebar } from "@/features/appointments/components/ConsultationSidebar";
import { ConsultationSkeleton } from "@/features/appointments/components/AppointmentsSkeleton";
import { ConsultationSubNav } from "@/features/appointments/components/ConsultationSubNav";
import { DiagnosticosTab } from "@/features/appointments/components/DiagnosticosTab";
import { PedidosImagiologia } from "@/features/appointments/components/PedidosImagiologia";
import { PedidosLaboratorio } from "@/features/appointments/components/PedidosLaboratorio";
import { ResultadosLaboratorioTab } from "@/features/appointments/components/ResultadosLaboratorioTab";
import { SeguimentoForm } from "@/features/appointments/components/SeguimentoForm";
import { SinaisVitaisForm } from "@/features/appointments/components/SinaisVitaisForm";
import { SOAPForm } from "@/features/appointments/components/SOAPForm";
import { AppointmentStatusBadge } from "@/features/appointments/components/AppointmentStatusBadge";
import { AltaDaConsulta } from "@/features/doctors/components/AltaDaConsulta";
import { PrescricoesDaConsulta } from "@/features/doctors/components/PrescricoesDaConsulta";
import { PrescricaoForm } from "@/features/doctors/components/PrescricaoForm";
import { usePermissions } from "@/hooks/usePermissions";
import { appointmentsService } from "@/services/appointments";
import { doctorsService } from "@/services/doctors";
import type { MedicamentoPrescrito } from "@/types/doctors";
import type { ClinicalTab, SOAPNote } from "@/types/clinicalRecord";
import type { AppointmentStatus } from "@/types/appointment";
import { getApiErrorMessage } from "@/utils/api-error";
import { formatDisplayDateTime } from "@/utils/date";

const EHR_TABS: { id: ClinicalTab; label: string }[] = [
  { id: "resumo", label: "Resumo" },
  { id: "vitais", label: "Sinais Vitais" },
  { id: "soap", label: "Notas SOAP" },
  { id: "diagnosticos", label: "Diagnósticos" },
  { id: "laboratorio", label: "Laboratório" },
  { id: "prescricao", label: "Prescrição" },
  { id: "imagiologia", label: "Imagiologia" },
  { id: "seguimento", label: "Seguimento" },
  { id: "alta", label: "Alta" },
];

interface ConsultaClinicaProps {
  appointmentId: number;
}

export function ConsultaClinica({ appointmentId }: ConsultaClinicaProps) {
  const { showToast } = useToast();
  const { hasPermission } = usePermissions();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<ClinicalTab>("resumo");
  /** Separadores já abertos ficam montados, para não perder texto ao mudar de separador. */
  const [abertos, setAbertos] = useState<ClinicalTab[]>(["resumo"]);
  /** Separadores com alterações ainda não guardadas. */
  const [porGuardar, setPorGuardar] = useState<ClinicalTab[]>([]);
  /** Última gravação automática do SOAP: concluir espera por ela. */
  const soapEmCurso = useRef<Promise<unknown> | null>(null);
  const [prescricaoKey, setPrescricaoKey] = useState(0);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["clinical-record", appointmentId],
    queryFn: () => appointmentsService.getClinicalRecord(appointmentId),
    enabled: Number.isFinite(appointmentId),
  });

  const consultaAberta = data?.consulta.status === "EM_CONSULTA";

  // Fechar ou recarregar a página com a consulta em curso: o navegador pede confirmação.
  useEffect(() => {
    if (!consultaAberta) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [consultaAberta]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["clinical-record", appointmentId] });
    void queryClient.invalidateQueries({ queryKey: ["appointment", appointmentId] });
  };

  const onSaved = () => setLastSaved(new Date());
  const guardado = (id: ClinicalTab) => {
    onSaved();
    setPorGuardar((prev) => prev.filter((t) => t !== id));
  };

  const vitalsMutation = useMutation({
    mutationFn: (payload: object) => appointmentsService.saveVitalSigns(appointmentId, payload),
    onSuccess: () => { showToast("Sinais vitais guardados.", "success"); guardado("vitais"); invalidate(); },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  const soapMutation = useMutation({
    mutationFn: (payload: object) =>
      appointmentsService.updateClinical(appointmentId, payload as Record<string, string>),
    onSuccess: () => { onSaved(); invalidate(); },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  const diagnosisMutation = useMutation({
    mutationFn: (payload: { codigo_cid10: string; descricao: string; tipo: string }) =>
      appointmentsService.addDiagnosis(appointmentId, payload),
    onSuccess: () => { showToast("Diagnóstico adicionado.", "success"); guardado("diagnosticos"); invalidate(); },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  const labMutation = useMutation({
    mutationFn: (payload: object) => appointmentsService.addLabOrder(
      appointmentId,
      payload as { tipo_exame?: string; servico_id?: number },
    ),
    onSuccess: () => { showToast("Pedido de laboratório emitido.", "success"); guardado("laboratorio"); invalidate(); },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  const imagingMutation = useMutation({
    mutationFn: (payload: object) => appointmentsService.addImagingOrder(appointmentId, payload as { tipo_exame?: string; servico_id?: number }),
    onSuccess: () => { showToast("Pedido de imagiologia emitido.", "success"); guardado("imagiologia"); invalidate(); },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  const followUpMutation = useMutation({
    mutationFn: (payload: { data_retorno: string; motivo: string; observacoes?: string }) =>
      appointmentsService.saveFollowUp(appointmentId, payload),
    onSuccess: () => { showToast("Data de retorno guardada. A Receção também a vê.", "success"); guardado("seguimento"); invalidate(); },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  const prescriptionMutation = useMutation({
    mutationFn: (payload: {
      consulta_id: number;
      observacoes?: string;
      medicamentos: MedicamentoPrescrito[];
    }) => doctorsService.createPrescription(payload),
    onSuccess: () => {
      showToast("Prescrição criada.", "success");
      setPrescricaoKey((k) => k + 1); // formulário limpo, para não repetir a mesma prescrição
      guardado("prescricao");
      void queryClient.invalidateQueries({ queryKey: ["doctor-prescriptions"] });
    },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  const addendumMutation = useMutation({
    mutationFn: (texto: string) => appointmentsService.addAddendum(appointmentId, texto),
    onSuccess: () => { showToast("Adenda acrescentada.", "success"); invalidate(); },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  const startMutation = useMutation({
    mutationFn: () => appointmentsService.start(appointmentId),
    onSuccess: () => {
      showToast("Consulta iniciada.", "success");
      invalidate();
      for (const key of ["consultation-queue", "consultas-dashboard", "appointments-today"]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  const finishMutation = useMutation({
    mutationFn: async () => {
      await soapEmCurso.current; // se as notas não foram guardadas, não concluir
      return appointmentsService.finish(appointmentId);
    },
    onSuccess: () => {
      showToast("Consulta concluída.", "success");
      setPorGuardar([]);
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ["consultation-queue"] });
    },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  const isSaving =
    vitalsMutation.isPending ||
    soapMutation.isPending ||
    diagnosisMutation.isPending ||
    labMutation.isPending ||
    imagingMutation.isPending ||
    followUpMutation.isPending ||
    prescriptionMutation.isPending;

  if (isLoading || !data) return <ConsultationSkeleton />;
  if (isError) return <ErrorState message="Não foi possível carregar o prontuário." onRetry={() => void refetch()} />;

  const editavel = data.consulta.editavel;
  const status = data.consulta.status as AppointmentStatus;
  const porIniciar = status === "AGENDADA" || status === "CONFIRMADA" || status === "EM_ESPERA";
  const atendida = status === "EM_CONSULTA" || status === "CONCLUIDA";
  const tabs = EHR_TABS.filter((t) => t.id !== "alta" || hasPermission("doctors.discharge"));

  const guardarSoap = (nota: SOAPNote) => {
    const gravacao = soapMutation.mutateAsync(nota);
    gravacao.catch(() => undefined); // o erro já é mostrado pela própria gravação
    soapEmCurso.current = gravacao;
  };

  const painel = (id: ClinicalTab, conteudo: ReactNode) =>
    abertos.includes(id) ? (
      <div
        // Ao concluir, recomeça dos dados guardados: texto não guardado não pode parecer registado.
        key={`${id}-${editavel ? "aberta" : "fechada"}`}
        hidden={tab !== id}
        onInput={(e) => {
          // A pesquisa de exames não é uma alteração; o SOAP guarda-se sozinho.
          if (id === "soap" || (id === "laboratorio" && (e.target as HTMLInputElement).type !== "checkbox")) return;
          setPorGuardar((prev) => (prev.includes(id) ? prev : [...prev, id]));
        }}
      >
        {conteudo}
      </div>
    ) : null;

  const concluir = () => {
    const nomes = EHR_TABS.filter((t) => porGuardar.includes(t.id)).map((t) => t.label);
    if (
      nomes.length > 0 &&
      !window.confirm(`Há dados por guardar em: ${nomes.join(", ")}.\n\nSe concluir agora, perdem-se. Concluir na mesma?`)
    ) {
      return;
    }
    finishMutation.mutate();
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Prontuário Electrónico</h1>
          <p className="text-sm text-slate-500">Registo clínico da consulta</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <AutoSaveIndicator isSaving={isSaving} lastSaved={lastSaved} />
          <AppointmentStatusBadge status={status} />
        </div>
      </div>

      <ConsultationSubNav />

      <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
        <div className="min-w-0 space-y-6">
          <ConsultationPatientHeader paciente={data.paciente} consulta={data.consulta} />

          {porIniciar ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-4"
            >
              <p className="text-sm text-amber-900">
                A consulta ainda não começou. Inicie-a para poder escrever no prontuário.
              </p>
              {hasPermission("appointments.start") ? (
                <Button
                  variant="primary"
                  onClick={() => startMutation.mutate()}
                  disabled={startMutation.isPending}
                  isLoading={startMutation.isPending}
                >
                  Iniciar consulta
                </Button>
              ) : null}
            </div>
          ) : !editavel ? (
            <p role="status" className="rounded-xl border border-border bg-surface px-5 py-4 text-sm text-text-muted">
              {status === "CONCLUIDA"
                ? "Consulta concluída. O prontuário está bloqueado; pode acrescentar uma adenda no fim da página."
                : "Esta consulta não se realizou. O prontuário é só de leitura."}
            </p>
          ) : null}

          <nav
            className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-surface p-1.5 shadow-sm sm:flex-wrap"
            aria-label="Secções do prontuário"
          >
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setAbertos((prev) => (prev.includes(t.id) ? prev : [...prev, t.id]));
                }}
                className={`shrink-0 rounded-xl px-4 py-2.5 text-sm font-medium transition focus-ring ${
                  tab === t.id
                    ? "bg-primary-600 text-white shadow-md shadow-primary-600/20"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>

          <div className="animate-fade-in">
            {tab === "resumo" && (
              <Card title="Resumo da consulta">
                <dl className="grid gap-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-semibold text-slate-400 uppercase">Motivo</dt>
                    <dd className="mt-1 text-slate-900">{data.consulta.chief_complaint || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-slate-400 uppercase">Início</dt>
                    <dd className="mt-1 text-slate-900">
                      {data.consulta.started_at ? formatDisplayDateTime(data.consulta.started_at) : "—"}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-semibold text-slate-400 uppercase">Notas clínicas</dt>
                    <dd className="mt-1 text-slate-700">{data.consulta.clinical_notes || "—"}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-semibold text-slate-400 uppercase">Diagnóstico</dt>
                    <dd className="mt-1 text-slate-700">{data.consulta.diagnosis || "—"}</dd>
                  </div>
                </dl>
                <Link
                  to={`/patients/${data.paciente.id}`}
                  className="mt-4 inline-block text-sm font-medium text-primary-600 hover:text-primary-700"
                >
                  Ver ficha completa do paciente →
                </Link>
              </Card>
            )}

            {painel(
              "vitais",
              <SinaisVitaisForm
                initial={data.sinais_vitais}
                triage={data.sinais_vitais_triagem}
                disabled={!editavel}
                onSubmit={(v) => vitalsMutation.mutate(v)}
                isPending={vitalsMutation.isPending}
              />,
            )}

            {painel(
              "soap",
              <SOAPForm
                initial={data.anotacao_soap}
                disabled={!editavel}
                onSubmit={guardarSoap}
                onAutosave={guardarSoap}
                isPending={soapMutation.isPending}
              />,
            )}

            {painel(
              "diagnosticos",
              <DiagnosticosTab
                diagnosticos={data.diagnosticos}
                disabled={!editavel}
                onAdd={(d) => diagnosisMutation.mutate(d)}
                isPending={diagnosisMutation.isPending}
              />,
            )}

            {painel(
              "laboratorio",
              <div className="space-y-6">
                <PedidosLaboratorio
                  pedidos={data.pedidos_laboratorio}
                  disabled={!editavel}
                  onAdd={(d) => labMutation.mutateAsync(d)}
                  isPending={labMutation.isPending}
                />
                <ResultadosLaboratorioTab resultados={data.resultados_laboratoriais ?? []} />
              </div>,
            )}

            {painel(
              "imagiologia",
              <PedidosImagiologia
                pedidos={data.pedidos_imagiologia}
                disabled={!editavel}
                onAdd={(d) => imagingMutation.mutateAsync(d)}
                isPending={imagingMutation.isPending}
              />,
            )}

            {painel(
              "prescricao",
              <div className="space-y-6">
                {hasPermission("doctors.prescription") ? <PrescricoesDaConsulta consultaId={appointmentId} /> : null}
                {atendida ? (
                  <Card title="Nova prescrição">
                    <PrescricaoForm
                      key={prescricaoKey}
                      consultaId={appointmentId}
                      onSubmit={(values) => prescriptionMutation.mutate(values)}
                      isPending={prescriptionMutation.isPending}
                    />
                  </Card>
                ) : null}
              </div>,
            )}

            {painel(
              "seguimento",
              <SeguimentoForm
                initial={data.seguimento}
                disabled={!editavel}
                onSubmit={(d) => followUpMutation.mutate(d)}
                isPending={followUpMutation.isPending}
              />,
            )}

            {painel(
              "alta",
              atendida ? (
                <AltaDaConsulta consultaId={appointmentId} onSaved={() => guardado("alta")} />
              ) : (
                <Card title="Alta médica">
                  <p className="text-sm text-text-muted">A alta só pode ser dada depois de iniciar a consulta.</p>
                </Card>
              ),
            )}

            {!editavel && data.consulta.status === "CONCLUIDA" && (
              <AdendasConsulta
                adendas={data.adendas ?? []}
                canAdd={hasPermission("appointments.clinical")}
                isPending={addendumMutation.isPending}
                onAdd={(texto) => addendumMutation.mutate(texto)}
              />
            )}
          </div>
        </div>

        <ConsultationSidebar data={data} />
      </div>

      {editavel && (
        <div className="fixed right-0 bottom-0 left-0 z-40 border-t border-slate-200 bg-surface/95 px-4 py-3 backdrop-blur-md lg:left-64">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
            <AutoSaveIndicator isSaving={isSaving} lastSaved={lastSaved} />
            <div className="flex gap-2">
              <Link
                to="/consultations/queue"
                onClick={(e) => {
                  if (
                    !window.confirm(
                      "A consulta ainda não foi concluída.\n\nSe sair, ela fica aberta e aparece em «Consultas por concluir». Sair na mesma?",
                    )
                  ) {
                    e.preventDefault();
                  }
                }}
              >
                <Button variant="outline">Voltar à fila</Button>
              </Link>
              <Button
                variant="primary"
                onClick={concluir}
                disabled={finishMutation.isPending}
                isLoading={finishMutation.isPending}
              >
                Concluir consulta
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
