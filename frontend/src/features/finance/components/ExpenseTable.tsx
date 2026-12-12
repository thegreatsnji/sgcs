import { Badge, Button, Table } from "@/design-system";
import type { BadgeProps } from "@/design-system";
import type { Expense } from "@/types/finance";
import { formatDisplayDate } from "@/utils/date";

export type ExpenseAction = "approve" | "pay";

const ESTADO: Record<string, { label: string; variant: BadgeProps["variant"] }> = {
  PENDENTE: { label: "Pendente", variant: "warning" },
  APROVADA: { label: "Aprovada", variant: "info" },
  PAGA: { label: "Paga", variant: "success" },
  CANCELADA: { label: "Cancelada", variant: "default" },
};

interface ExpenseTableProps {
  expenses: Expense[];
  /** Sem esta função, a tabela é só de leitura. */
  onAction?: (expense: Expense, action: ExpenseAction) => void;
}

export function ExpenseTable({ expenses, onAction }: ExpenseTableProps) {
  return (
    <Table<Expense>
      data={expenses}
      getRowKey={(e) => e.id}
      emptyMessage="Nenhuma despesa registada."
      columns={[
        { key: "fornecedor", header: "Fornecedor" },
        { key: "categoria", header: "Categoria" },
        { key: "valor", header: "Valor", render: (e) => `${e.valor} FCFA` },
        {
          key: "estado",
          header: "Estado",
          render: (e) => (
            <Badge variant={ESTADO[e.estado]?.variant}>{ESTADO[e.estado]?.label ?? e.estado}</Badge>
          ),
        },
        { key: "data", header: "Data", render: (e) => formatDisplayDate(e.data) },
        ...(onAction
          ? [
              {
                key: "acoes",
                header: "Acções",
                render: (e: Expense) =>
                  e.estado === "PENDENTE" ? (
                    <Button size="sm" variant="outline" onClick={() => onAction(e, "approve")}>
                      Aprovar
                    </Button>
                  ) : e.estado === "APROVADA" ? (
                    <Button size="sm" onClick={() => onAction(e, "pay")}>
                      Pagar
                    </Button>
                  ) : (
                    "—"
                  ),
              },
            ]
          : []),
      ]}
    />
  );
}
