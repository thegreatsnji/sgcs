import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";

import { Button, ErrorState, LoadingState, Modal, useToast } from "@/design-system";
import { ExpenseTable, type ExpenseAction } from "@/features/finance/components/ExpenseTable";
import { FinanceSubNav } from "@/features/finance/components/FinanceSubNav";
import { usePermissions } from "@/hooks/usePermissions";
import { financeService } from "@/services/finance/finance.service";
import type { Expense } from "@/types/finance";
import { getApiErrorMessage } from "@/utils/api-error";

export function ExpensesPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("finance.expense");
  const [pending, setPending] = useState<{ expense: Expense; action: ExpenseAction } | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["finance-expenses"],
    queryFn: () => financeService.listExpenses(),
  });

  const mutation = useMutation({
    mutationFn: ({ expense, action }: { expense: Expense; action: ExpenseAction }) =>
      action === "approve"
        ? financeService.approveExpense(expense.id)
        : financeService.payExpense(expense.id),
    onSuccess: (_, { action }) => {
      showToast(action === "approve" ? "Despesa aprovada." : "Despesa paga.", "success");
      setPending(null);
    },
    onError: (error) => showToast(getApiErrorMessage(error), "error"),
    onSettled: () => {
      // Pagar mexe no saldo do caixa, nos movimentos e nos relatórios.
      void queryClient.invalidateQueries({
        predicate: ({ queryKey }) => String(queryKey[0]).startsWith("finance-"),
      });
    },
  });

  const paying = pending?.action === "pay";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Despesas</h2>
          <p className="mt-1 text-slate-600">Registo e aprovação de despesas da clínica.</p>
        </div>
        {canManage ? (
          <Link to="/finance/expenses/new">
            <Button variant="primary">Nova despesa</Button>
          </Link>
        ) : null}
      </div>
      <FinanceSubNav />

      {isLoading ? (
        <LoadingState message="A carregar despesas..." />
      ) : isError ? (
        <ErrorState message="Não foi possível carregar as despesas." onRetry={() => void refetch()} />
      ) : (
        <ExpenseTable
          expenses={data?.results ?? []}
          onAction={canManage ? (expense, action) => setPending({ expense, action }) : undefined}
        />
      )}

      <Modal
        open={pending !== null}
        title={paying ? "Pagar despesa" : "Aprovar despesa"}
        description={
          pending
            ? `${pending.expense.fornecedor} — ${pending.expense.valor} FCFA. ${
                paying
                  ? "O valor sai do caixa aberto e não pode ser anulado aqui."
                  : "Depois de aprovada, a despesa pode ser paga."
              }`
            : undefined
        }
        confirmLabel={mutation.isPending ? "A guardar…" : paying ? "Confirmar pagamento" : "Confirmar aprovação"}
        confirmDisabled={mutation.isPending}
        onConfirm={() => pending && mutation.mutate(pending)}
        onClose={() => setPending(null)}
      />
    </div>
  );
}
