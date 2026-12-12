import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { Button, Card, Input, useToast } from "@/design-system";
import { PRIORITY_OPTIONS } from "@/constants/reception";
import { PatientSearchSelect } from "@/features/reception/components/PatientSearchSelect";
import { billingService } from "@/services/billing/billing.service";
import { receptionService } from "@/services/reception";
import type { PatientListItem } from "@/types/patient";
import { getApiErrorMessage } from "@/utils/api-error";

function formatFcfa(preco: string) {
  const n = Number(preco);
  return Number.isNaN(n) ? `${preco} FCFA` : `${n.toLocaleString("pt-PT")} FCFA`;
}

const selectClassName =
  "w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-text shadow-sm outline-none transition focus:border-primary-500 focus:ring-2 focus:ring-primary-100";

/**
 * Exame directo (walk-in): o utente vem só fazer análises, sem consulta médica.
 * Regista os pedidos e abre logo a fatura com os exames; após o pagamento o
 * laboratório pode processar.
 */
export function LabWalkInPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [patient, setPatient] = useState<PatientListItem | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [search, setSearch] = useState("");
  const [prioridade, setPrioridade] = useState("NORMAL");
  const [medicoExterno, setMedicoExterno] = useState("");
  const [observacoes, setObservacoes] = useState("");

  const { data: services, isLoading } = useQuery({
    queryKey: ["billing-services", "laboratorio"],
    queryFn: () =>
      billingService.listServices({ activo: true, operacional: true, categoria: "LABORATORIO", page_size: 500 }),
  });

  const labServices = useMemo(() => {
    const term = search.trim().toLowerCase();
    const all = services?.results ?? [];
    if (!term) return all;
    return all.filter(
      (s) => s.nome.toLowerCase().includes(term) || s.codigo.toLowerCase().includes(term),
    );
  }, [services?.results, search]);

  const total = useMemo(
    () =>
      (services?.results ?? [])
        .filter((s) => selected.includes(s.id))
        .reduce((sum, s) => sum + (Number(s.preco) || 0), 0),
    [services?.results, selected],
  );

  const createMutation = useMutation({
    mutationFn: () =>
      receptionService.createLabWalkIn({
        patient_id: patient!.id,
        servico_ids: selected,
        prioridade,
        medico_externo: medicoExterno.trim(),
        observacoes: observacoes.trim(),
      }),
    onSuccess: (pedidos) => {
      showToast(
        pedidos.length > 1
          ? `${pedidos.length} exames registados. Cobre agora para o laboratório processar.`
          : "Exame registado. Cobre agora para o laboratório processar.",
        "success",
      );
      // Uma só fatura com todos os exames; após o pagamento ficam regularizados.
      const params = new URLSearchParams({
        paciente: String(patient!.id),
        servico: selected.join(","),
        pedido_lab: pedidos.map((p) => p.id).join(","),
        origem_lab: "DIRECTO",
        retorno: "/reception/lab-orders",
      });
      void navigate(`/billing/invoices/new?${params.toString()}`);
    },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  function toggle(id: number) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  const canSubmit = Boolean(patient) && selected.length > 0 && !createMutation.isPending;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-xs font-semibold tracking-widest text-emerald-700 uppercase">Receção</p>
        <h1 className="text-2xl font-bold tracking-tight text-text sm:text-3xl">Exame directo</h1>
        <p className="mt-1 text-sm text-text-muted">
          Utente que vem só fazer análises, <strong className="font-semibold text-text">sem consulta</strong>.
          Registe os exames, cobre, e o laboratório processa após o pagamento.
        </p>
      </div>

      <Card title="1. Utente" description="Pesquise por nome, telefone ou n.º de processo.">
        <PatientSearchSelect value={patient?.id ?? null} onSelectPatient={setPatient} />
        <div className="mt-4">
          <Link
            to={`/patients/new?retorno=${encodeURIComponent("/reception/lab-walk-in")}`}
            className="text-sm font-semibold text-primary-600 hover:text-primary-700"
          >
            Registar novo utente →
          </Link>
        </div>
      </Card>

      <Card
        title="2. Exames"
        description="Escolha um ou mais exames do catálogo do laboratório."
      >
        <Input
          label="Pesquisar exame"
          placeholder="Ex.: glicemia, malária, hemograma"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="mt-4 max-h-80 space-y-2 overflow-y-auto pr-1">
          {isLoading ? (
            <p className="text-sm text-text-muted">A carregar catálogo…</p>
          ) : labServices.length === 0 ? (
            <p className="text-sm text-text-muted">Nenhum exame encontrado.</p>
          ) : (
            labServices.map((svc) => {
              const checked = selected.includes(svc.id);
              return (
                <label
                  key={svc.id}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition ${
                    checked
                      ? "border-primary-500 bg-primary-50/70 ring-2 ring-primary-100 dark:bg-primary-950/30"
                      : "border-border bg-surface hover:border-primary-300"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <input type="checkbox" checked={checked} onChange={() => toggle(svc.id)} />
                    <span>
                      <span className="block text-sm font-medium text-text">{svc.nome}</span>
                      <span className="font-mono text-xs text-text-muted">{svc.codigo}</span>
                    </span>
                  </span>
                  <span className="text-sm whitespace-nowrap text-text-muted">{formatFcfa(svc.preco)}</span>
                </label>
              );
            })
          )}
        </div>
        {selected.length > 0 ? (
          <p className="mt-4 text-sm text-text">
            {selected.length} exame{selected.length === 1 ? "" : "s"} · Total{" "}
            <strong>{total.toLocaleString("pt-PT")} FCFA</strong>
          </p>
        ) : null}
      </Card>

      <Card title="3. Detalhes" description="Opcional.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="walkin_prioridade" className="block text-sm font-medium text-text">
              Prioridade
            </label>
            <select
              id="walkin_prioridade"
              className={selectClassName}
              value={prioridade}
              onChange={(e) => setPrioridade(e.target.value)}
            >
              {PRIORITY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <Input
            label="Médico requisitante (externo)"
            placeholder="Se trouxe requisição de outro médico/hospital"
            value={medicoExterno}
            maxLength={150}
            onChange={(e) => setMedicoExterno(e.target.value)}
          />
        </div>
        <div className="mt-4">
          <Input
            label="Observações para o laboratório"
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
          />
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/reception/lab-orders" className="text-sm font-semibold text-primary-600 hover:text-primary-700">
          Ver exames a regularizar
        </Link>
        <Button disabled={!canSubmit} isLoading={createMutation.isPending} onClick={() => createMutation.mutate()}>
          Registar e cobrar
        </Button>
      </div>
    </div>
  );
}
