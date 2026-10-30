import type { PagamentoHoje } from "@/types/appointment";

const STYLES: Record<PagamentoHoje, { label: string; className: string }> = {
  PAGO: { label: "Pago", className: "bg-emerald-100 text-emerald-800" },
  PARCIAL: { label: "Pagamento parcial", className: "bg-amber-100 text-amber-800" },
  POR_PAGAR: { label: "Por pagar", className: "bg-red-100 text-red-800" },
};

/** Estado do pagamento de hoje do utente (mesma regra da Receção). */
export function PaymentStatusBadge({ status }: { status?: PagamentoHoje | null }) {
  if (!status) return null;
  const style = STYLES[status];
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${style.className}`}
      title={status === "PAGO" ? undefined : "Peça ao utente para passar na Receção"}
    >
      {style.label}
    </span>
  );
}
