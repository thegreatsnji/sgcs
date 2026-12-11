import { useQuery } from "@tanstack/react-query";

import { Panel, PanelNote, RowsSkeleton } from "@/components/dashboards/DashboardKit";
import { patientsService } from "@/services/patients";
import { formatDisplayDateTime } from "@/utils/date";
import { isImportedHistory } from "@/utils/historyProvenance";

const RECENT_EVENTS = 8;

/** Últimos eventos do paciente; o resto fica no separador «Histórico». */
export function PatientTimeline({ patientId }: { patientId: number }) {
  const { data, isError } = useQuery({
    queryKey: ["patient-history", String(patientId), "recent"],
    queryFn: () => patientsService.listHistory(patientId, { page_size: RECENT_EVENTS }),
  });

  return (
    <Panel
      title="Histórico recente"
      links={[{ to: `/patients/${patientId}/history`, label: "Ver histórico completo" }]}
    >
      {data ? (
        data.results.length > 0 ? (
          <ol className="divide-y divide-border px-5">
            {data.results.map((entry) => (
              <li key={entry.id} className="py-4 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="font-medium text-text">{entry.title}</p>
                  <time className="text-text-muted tabular-nums" dateTime={entry.event_date}>
                    {formatDisplayDateTime(entry.event_date)}
                  </time>
                </div>
                {entry.description ? <p className="mt-1 text-text-muted">{entry.description}</p> : null}
                {entry.recorded_by?.full_name || isImportedHistory(entry.source_module) ? (
                  <p className="mt-1 text-xs text-text-muted">
                    {[
                      entry.recorded_by?.full_name,
                      isImportedHistory(entry.source_module) ? "Registo anterior da clínica" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <PanelNote>Ainda não há eventos registados.</PanelNote>
        )
      ) : isError ? (
        <PanelNote>Não foi possível carregar o histórico.</PanelNote>
      ) : (
        <RowsSkeleton />
      )}
    </Panel>
  );
}
