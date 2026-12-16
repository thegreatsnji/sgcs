import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { Badge, Button, Card, EmptyState, LoadingState, useToast } from "@/design-system";
import { LaboratorySubNav } from "@/features/laboratory/components/LaboratorySubNav";
import { ResultadoForm } from "@/features/laboratory/results/components/ResultadoForm";
import { laboratoryResultsService, laboratoryService } from "@/services/laboratory";
import { getApiErrorMessage } from "@/utils/api-error";

export function ResultCreatePage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [params] = useSearchParams();
  // Sem ?pedido= (ou inválido) → escolher o pedido numa lista com o utente identificado.
  const pedidoId = Number(params.get("pedido")) || null;

  const { data: pedido, isLoading } = useQuery({
    queryKey: ["laboratory-order", pedidoId],
    queryFn: () => laboratoryService.get(pedidoId!),
    enabled: pedidoId != null,
  });

  // Pedidos prontos para resultado: em processamento ou processados, ainda sem resultado.
  const { data: ready, isLoading: readyLoading } = useQuery({
    queryKey: ["laboratory-ready-for-result"],
    queryFn: async () => {
      const [inProgress, processed] = await Promise.all([
        laboratoryService.list({ estado: "EM_PROCESSAMENTO", page_size: 100 }),
        laboratoryService.list({ estado: "CONCLUIDO", page_size: 100 }),
      ]);
      return [...inProgress.results, ...processed.results].filter((o) => !o.resultado_estado);
    },
    enabled: pedidoId == null,
  });

  // Modelo do exame guardado pelo laboratório: o formulário abre com as linhas, sem valores.
  const { data: modelo, isLoading: modeloLoading } = useQuery({
    queryKey: ["laboratory-result-template", pedidoId],
    queryFn: () => laboratoryResultsService.getTemplate(pedidoId!),
    enabled: pedidoId != null,
  });

  const mutation = useMutation({
    mutationFn: laboratoryResultsService.create,
    onSuccess: (resultado) => {
      showToast("Resultado criado com sucesso.", "success");
      void navigate(`/laboratory/results/${resultado.id}`);
    },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  if (pedidoId == null) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Novo Resultado</h1>
          <p className="mt-1 text-slate-500">
            Escolha o pedido. Confirme o nome e o n.º de processo do utente antes de registar.
          </p>
        </div>
        <LaboratorySubNav />
        {readyLoading ? (
          <LoadingState message="A carregar pedidos..." />
        ) : !ready?.length ? (
          <EmptyState
            title="Sem pedidos prontos para resultado"
            description="Um pedido fica disponível aqui depois de «Iniciar processamento»."
          />
        ) : (
          <Card>
            <ul className="divide-y divide-slate-100">
              {ready.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">
                      {o.paciente.full_name}{" "}
                      <span className="font-mono text-xs text-slate-500">{o.paciente.patient_number}</span>
                    </p>
                    <p className="text-sm text-slate-600">
                      <span className="font-mono">{o.numero_pedido}</span> ·{" "}
                      {o.exames.map((e) => e.nome_exame).join(", ") || "—"}
                      {o.origem === "DIRECTO" ? (
                        <Badge variant="info" className="ml-2">
                          Exame directo
                        </Badge>
                      ) : null}
                    </p>
                  </div>
                  <Link to={`/laboratory/results/new?pedido=${o.id}`}>
                    <Button size="sm">Registar resultado</Button>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    );
  }

  if (isLoading || modeloLoading || !pedido) return <LoadingState message="A carregar pedido..." />;

  const menor = Boolean(modelo) && pedido.paciente.age_years != null && pedido.paciente.age_years < 18;
  const semLimitesPorSexo = (modelo?.parametros ?? []).some(
    (linha) => linha.depende_do_sexo && !linha.valor_minimo && !linha.valor_maximo,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Registo de Resultado</h1>
          <p className="mt-1 text-slate-500">{pedido.numero_pedido} — entrada profissional de resultados</p>
        </div>
        <Link to={`/laboratory/${pedido.id}`}>
          <Button variant="ghost">Voltar ao pedido</Button>
        </Link>
      </div>
      <LaboratorySubNav />
      {modelo ? (
        <p className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          Modelo de «{modelo.nome_exame}» carregado: preencha só os valores. Linhas sem valor não são guardadas.
        </p>
      ) : null}
      {semLimitesPorSexo ? (
        <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Este exame tem referências diferentes para homens e mulheres, e falta a do sexo deste utente
          (ou o sexo não está na ficha). Sem ela, o valor fica «Não avaliado».
        </p>
      ) : null}
      {menor ? (
        <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Utente menor de 18 anos: os valores de referência do modelo são de adultos. Ajuste-os se o laboratório
          tiver valores próprios para a idade.
        </p>
      ) : null}
      <ResultadoForm
        initial={{
          pedido_laboratorial: pedido.id,
          parametros: (modelo?.parametros ?? []).map((linha, ordem) => ({
            ...linha,
            valor: "",
            interpretacao: "",
            ordem,
          })),
        }}
        patientInfo={{
          full_name: pedido.paciente.full_name,
          patient_number: pedido.paciente.patient_number,
          numero_pedido: pedido.numero_pedido,
          medico_nome: pedido.medico?.full_name ?? (pedido.medico_externo || undefined),
        }}
        onSubmit={(values) => mutation.mutate(values)}
        isPending={mutation.isPending}
      />
    </div>
  );
}
