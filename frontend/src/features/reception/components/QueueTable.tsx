import { Link } from "react-router-dom";

import { TRIAGE_COLOR_LABELS } from "@/constants/reception";
import { Button, Table } from "@/design-system";
import { buildAtendimentoUrl } from "@/features/reception/constants/atendimentoSteps";
import { QUEUE_OPERATIONAL_LABELS } from "@/features/reception/components/QueueStatusBadge";
import { formatEstimatedWaitLabel } from "@/features/reception/utils/formatQueueDisplay";
import type { QueuePriority, QueueStatus, TriageColor, WaitingQueueEntry } from "@/types/reception";
import { formatDisplayDateTime } from "@/utils/date";

const TRIAGE_DOT: Record<TriageColor, string> = {
  GREEN: "bg-emerald-500",
  YELLOW: "bg-amber-400",
  RED: "bg-red-500",
};

/** Só as prioridades que pedem atenção são assinaladas. */
const PRIORITY_ALERT: Partial<Record<QueuePriority, { label: string; className: string }>> = {
  HIGH: { label: "Prioridade alta", className: "text-amber-700 dark:text-amber-400" },
  EMERGENCY: { label: "Emergência", className: "text-red-700 dark:text-red-400" },
};

const STATUS_CLASS: Partial<Record<QueueStatus, string>> = {
  CALLED: "font-semibold text-primary-700 dark:text-primary-400",
  IN_SERVICE: "font-semibold text-emerald-700 dark:text-emerald-400",
};

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

/** Entradas de hoje mostram só a hora; as de outro dia mostram também a data. */
function formatEntry(iso: string): string {
  return isToday(iso)
    ? new Date(iso).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })
    : formatDisplayDateTime(iso);
}

interface QueueTableProps {
  entries: WaitingQueueEntry[];
  emptyMessage: string;
  onAssign: (entry: WaitingQueueEntry) => void;
  onCall: (entry: WaitingQueueEntry) => void;
  /** Entrada cuja chamada está a ser enviada. */
  callingId: number | null;
}

export function QueueTable({ entries, emptyMessage, onAssign, onCall, callingId }: QueueTableProps) {
  return (
    <Table<WaitingQueueEntry>
      flush
      data={entries}
      getRowKey={(row) => row.id}
      emptyMessage={emptyMessage}
      columns={[
        {
          key: "position",
          header: "N.º",
          render: (row) => <span className="font-semibold tabular-nums">{row.position}</span>,
        },
        {
          key: "patient",
          header: "Utente",
          render: (row) => (
            <div className="min-w-40">
              <Link
                to={`/patients/${row.patient.id}`}
                className="rounded font-medium text-text hover:underline focus-ring"
              >
                {row.patient.full_name}
              </Link>
              <p className="mt-0.5 text-xs text-text-muted tabular-nums">{row.patient.patient_number}</p>
            </div>
          ),
        },
        {
          key: "triage",
          header: "Triagem",
          render: (row) => {
            const alert = PRIORITY_ALERT[row.priority];
            return (
              <div className="whitespace-nowrap">
                {row.triage_color ? (
                  <span className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${TRIAGE_DOT[row.triage_color]}`}
                      aria-hidden
                    />
                    {TRIAGE_COLOR_LABELS[row.triage_color]}
                  </span>
                ) : alert ? null : (
                  <span className="text-text-muted">—</span>
                )}
                {alert ? (
                  <span className={`mt-0.5 block text-xs font-semibold ${alert.className}`}>{alert.label}</span>
                ) : null}
              </div>
            );
          },
        },
        {
          key: "doctor",
          header: "Médico",
          render: (row) =>
            row.assigned_doctor?.full_name ?? (
              <span className="whitespace-nowrap font-medium text-amber-700 dark:text-amber-400">
                Por atribuir
              </span>
            ),
        },
        {
          key: "status",
          header: "Estado",
          render: (row) => (
            <div className="whitespace-nowrap">
              <span className={STATUS_CLASS[row.status] ?? ""}>{QUEUE_OPERATIONAL_LABELS[row.status]}</span>
              {row.status === "WAITING" ? (
                <p className="mt-0.5 text-xs text-text-muted">
                  {formatEstimatedWaitLabel(row.estimated_wait_minutes)}
                </p>
              ) : null}
            </div>
          ),
        },
        {
          key: "check_in_time",
          header: "Entrada",
          render: (row) => (
            <span className="whitespace-nowrap tabular-nums">{formatEntry(row.check_in_time)}</span>
          ),
        },
        {
          key: "actions",
          header: "Acções",
          render: (row) => {
            const canAssign =
              row.status !== "COMPLETED" &&
              row.status !== "CANCELLED" &&
              (row.can_reassign_doctor !== false || !row.assigned_doctor);
            return (
              <div className="flex gap-2 whitespace-nowrap">
                {row.status === "WAITING" ? (
                  <Button size="sm" disabled={callingId !== null} onClick={() => onCall(row)}>
                    {callingId === row.id ? "A chamar…" : "Chamar"}
                  </Button>
                ) : null}
                {/* Já na consulta: o pagamento e o encaminhamento estão feitos. */}
                {row.status === "WAITING" || row.status === "CALLED" ? (
                  <Link
                    to={buildAtendimentoUrl({
                      passo: 3,
                      paciente: row.patient.id,
                      queue: row.id,
                      tipo: row.visit_purpose,
                    })}
                    aria-label={`Continuar o atendimento de ${row.patient.full_name}`}
                    className="inline-flex items-center rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text transition focus-ring hover:border-primary-300 hover:bg-surface-muted"
                  >
                    Continuar
                  </Link>
                ) : null}
                {canAssign ? (
                  <Button size="sm" variant="outline" onClick={() => onAssign(row)}>
                    {row.assigned_doctor ? "Alterar médico" : "Atribuir médico"}
                  </Button>
                ) : null}
              </div>
            );
          },
        },
      ]}
    />
  );
}
