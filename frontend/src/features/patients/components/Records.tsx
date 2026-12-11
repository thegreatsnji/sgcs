import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { RowsSkeleton } from "@/components/dashboards/DashboardKit";
import { ErrorState } from "@/design-system";

/** Lista de uma secção da ficha: distingue «a carregar» e «falhou» de «sem registos». */
export function Records<T>({
  query,
  failure,
  children,
}: {
  query: UseQueryResult<{ results: T[] }>;
  failure: string;
  children: (rows: T[]) => ReactNode;
}) {
  if (query.data) return children(query.data.results);
  if (query.isError) {
    return (
      <div className="p-5">
        <ErrorState message={failure} onRetry={() => void query.refetch()} />
      </div>
    );
  }
  return <RowsSkeleton />;
}
