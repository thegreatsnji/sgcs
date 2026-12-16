import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

import {
  ActionLink,
  DashboardHeader,
  DashboardPage,
  MetricGrid,
  PanelNote,
  RowsSkeleton,
} from "@/components/dashboards/DashboardKit";
import { PATIENT_PAGE_SIZE } from "@/constants/patients";
import { ErrorState, Modal, Pagination, useToast } from "@/design-system";
import { PatientFilters } from "@/features/patients/components/PatientFilters";
import { PatientMobileCard } from "@/features/patients/components/PatientMobileCard";
import { PatientsTable } from "@/features/patients/components/PatientsTable";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { usePermissions } from "@/hooks/usePermissions";
import { dashboardService } from "@/services/dashboard";
import { patientsService } from "@/services/patients";
import type { PatientListItem } from "@/types/patient";
import { getApiErrorMessage } from "@/utils/api-error";

import { ageGroupToBirthDates, type AgeGroup } from "../utils/patientUtils";

export function PatientsListPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { hasPermission } = usePermissions();

  const location = useLocation();
  const headerSearch = (location.state as { search?: string } | null)?.search ?? "";

  const [search, setSearch] = useState(headerSearch);
  const [gender, setGender] = useState("");
  const [isActive, setIsActive] = useState(headerSearch ? "" : "true");
  const [ageGroup, setAgeGroup] = useState<AgeGroup>("");
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<PatientListItem | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<PatientListItem | null>(null);

  // Nova pesquisa na barra de topo com a lista já aberta: procurar em todos os utentes, sem filtros antigos.
  useEffect(() => {
    if (!headerSearch) return;
    setSearch(headerSearch);
    setGender("");
    setIsActive("");
    setAgeGroup("");
    setPage(1);
  }, [headerSearch, location.key]);

  const debouncedSearch = useDebouncedValue(search);

  const { data, isError, isPlaceholderData, refetch } = useQuery({
    queryKey: ["patients", page, debouncedSearch, gender, isActive, ageGroup],
    queryFn: () =>
      patientsService.list({
        page,
        search: debouncedSearch || undefined,
        gender: (gender as PatientListItem["gender"]) || undefined,
        is_active: isActive === "" ? undefined : isActive === "true",
        ...ageGroupToBirthDates(ageGroup),
      }),
    // Mantém a lista no ecrã enquanto pesquisa; sem isto o campo perde o foco a cada letra.
    placeholderData: keepPreviousData,
  });

  const { data: kpiData } = useQuery({
    queryKey: ["clinical-dashboard"],
    queryFn: dashboardService.getClinicalSummary,
    enabled: hasPermission("patients.view"),
  });

  const refreshPatients = () => {
    void queryClient.invalidateQueries({ queryKey: ["patients"] });
    void queryClient.invalidateQueries({ queryKey: ["clinical-dashboard"] });
  };

  const deactivateMutation = useMutation({
    mutationFn: (id: number) => patientsService.deactivate(id),
    onSuccess: () => {
      showToast("Paciente desactivado.", "success");
      setDeactivateTarget(null);
      refreshPatients();
    },
    onError: (error) => showToast(getApiErrorMessage(error), "error"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => patientsService.remove(id),
    onSuccess: () => {
      showToast("Paciente eliminado.", "success");
      setDeleteTarget(null);
      refreshPatients();
    },
    onError: (error) => showToast(getApiErrorMessage(error), "error"),
  });

  const activateMutation = useMutation({
    mutationFn: (id: number) => patientsService.activate(id),
    onSuccess: () => {
      showToast("Paciente activado.", "success");
      refreshPatients();
    },
    onError: (error) => showToast(getApiErrorMessage(error), "error"),
  });

  const { mutate: activate } = activateMutation;
  const onActivate = useCallback((id: number) => activate(id), [activate]);

  // Ao desactivar o último paciente da última página, essa página deixa de existir.
  useEffect(() => {
    if (isError && page > 1) setPage(1);
  }, [isError, page]);

  const count = data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(count / PATIENT_PAGE_SIZE));
  const filtered = Boolean(debouncedSearch || gender || ageGroup || isActive !== "true");
  const cards = kpiData?.cards;

  return (
    <DashboardPage>
      <DashboardHeader
        title="Pacientes"
        subtitle="Fichas dos utentes da clínica"
        actions={
          hasPermission("patients.create") ? (
            <ActionLink to="/patients/new" variant="primary">
              Novo paciente
            </ActionLink>
          ) : null
        }
      />

      {cards ? (
        <section
          aria-label="Resumo"
          className="overflow-hidden rounded-xl border border-border bg-surface"
        >
          <MetricGrid
            columns={4}
            metrics={[
              { label: "Total", value: cards.total_patients.toLocaleString("pt-PT") },
              { label: "Activos", value: cards.active_patients.toLocaleString("pt-PT") },
              { label: "Inactivos", value: cards.inactive_patients.toLocaleString("pt-PT") },
              {
                label: "Novos",
                value: cards.new_patients_week.toLocaleString("pt-PT"),
                hint: "Últimos 7 dias",
              },
            ]}
          />
        </section>
      ) : null}

      <section aria-label="Lista" className="overflow-hidden rounded-xl border border-border bg-surface">
        <div className="border-b border-border px-5 py-4">
          <PatientFilters
            search={search}
            gender={gender}
            isActive={isActive}
            ageGroup={ageGroup}
            onSearchChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            onGenderChange={(value) => {
              setGender(value);
              setPage(1);
            }}
            onIsActiveChange={(value) => {
              setIsActive(value);
              setPage(1);
            }}
            onAgeGroupChange={(value) => {
              setAgeGroup(value);
              setPage(1);
            }}
          />
        </div>

        {/* Com erro e dados antigos no ecrã, estes já não correspondem à pesquisa feita. */}
        {isError ? (
          <div className="p-5">
            <ErrorState message="Não foi possível carregar a lista." onRetry={() => void refetch()} />
          </div>
        ) : !data ? (
          <RowsSkeleton />
        ) : (
          <div
            className={`transition-opacity ${isPlaceholderData ? "pointer-events-none opacity-50" : ""}`}
            aria-busy={isPlaceholderData}
          >
            {data.results.length === 0 ? (
              <PanelNote>
                {filtered
                  ? "Nenhum paciente encontrado. Ajuste a pesquisa ou os filtros."
                  : "Ainda não há pacientes registados."}
              </PanelNote>
            ) : (
              <>
                <div className="hidden md:block">
                  <PatientsTable
                    patients={data.results}
                    onDeactivate={setDeactivateTarget}
                    onActivate={onActivate} onDelete={setDeleteTarget}
                  />
                </div>
                <ul className="divide-y divide-border md:hidden">
                  {data.results.map((patient) => (
                    <PatientMobileCard
                      key={patient.id}
                      patient={patient}
                      onDeactivate={setDeactivateTarget}
                      onActivate={onActivate} onDelete={setDeleteTarget}
                    />
                  ))}
                </ul>
                <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3">
                  <span className="text-sm text-text-muted tabular-nums">
                    {count.toLocaleString("pt-PT")} {count === 1 ? "paciente" : "pacientes"}
                  </span>
                  <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
                </div>
              </>
            )}
          </div>
        )}
      </section>

      <Modal
        open={Boolean(deactivateTarget)}
        title="Desactivar paciente"
        description={`Confirma que quer desactivar ${deactivateTarget?.full_name}? Pode voltar a activar mais tarde.`}
        confirmLabel={deactivateMutation.isPending ? "A desactivar…" : "Desactivar"}
        confirmVariant="danger"
        confirmDisabled={deactivateMutation.isPending}
        onConfirm={() => deactivateTarget && deactivateMutation.mutate(deactivateTarget.id)}
        onClose={() => setDeactivateTarget(null)}
      />
      <Modal
        open={Boolean(deleteTarget)}
        title="Eliminar paciente"
        description={`Eliminar ${deleteTarget?.full_name} (${deleteTarget?.patient_number})? A ficha e todo o histórico deixam de aparecer no sistema. Use só para fichas repetidas ou criadas por engano; nos outros casos, desactive.`}
        confirmLabel={deleteMutation.isPending ? "A eliminar…" : "Eliminar"}
        confirmVariant="danger"
        confirmDisabled={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onClose={() => setDeleteTarget(null)}
      />
    </DashboardPage>
  );
}
