import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { Button, LoadingState } from "@/design-system";
import { SauVidaReceiptPrint } from "@/features/billing/components/SauVidaReceiptPrint";
import { useThermalReceiptPrint } from "@/features/billing/utils/thermalPrint";
import { ReceptionAtendimentoBanner } from "@/features/reception/components/ReceptionAtendimentoBanner";
import { billingService } from "@/services/billing/billing.service";

export function ReceiptDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const receiptId = Number(id);
  const segundaVia = searchParams.get("segunda_via") === "1";
  const autoPrint = searchParams.get("imprimir") === "1";
  const retorno = searchParams.get("retorno");
  useThermalReceiptPrint();

  const { data, isLoading } = useQuery({
    queryKey: ["billing-receipt", receiptId],
    queryFn: () => billingService.getReceipt(receiptId),
    enabled: Number.isFinite(receiptId),
  });

  // Mesma query que SauVidaReceiptPrint (cache partilhada): só imprimir com o recibo já no ecrã.
  const { data: printData } = useQuery({
    queryKey: ["receipt-print", receiptId, segundaVia],
    queryFn: () => billingService.getReceiptPrint(receiptId, segundaVia),
    enabled: autoPrint && Number.isFinite(receiptId),
  });

  useEffect(() => {
    if (!autoPrint || !printData) return;
    let cancelled = false;
    const startedAt = Date.now();
    // Esperar que o logótipo/emblema carreguem (máx. 3 s), senão saem em branco no papel.
    const tryPrint = () => {
      if (cancelled) return;
      const images = Array.from(document.querySelectorAll<HTMLImageElement>(".receipt-sauvida img"));
      const ready = images.length > 0 && images.every((img) => img.complete);
      if (ready || Date.now() - startedAt > 3000) {
        window.print();
        return;
      }
      window.setTimeout(tryPrint, 150);
    };
    const t = window.setTimeout(tryPrint, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [autoPrint, printData]);

  if (isLoading || !data) return <LoadingState />;

  return (
    <div className="receipt-page space-y-6">
      <div className="no-print">
        <ReceptionAtendimentoBanner retorno={retorno} />
      </div>
      <div className="no-print flex flex-wrap items-center gap-2">
        <Link to={`/billing/invoices`} className="text-sm font-medium text-primary-600 hover:text-primary-700">
          ← Faturação
        </Link>
        <Button type="button" variant="primary" onClick={() => window.print()}>
          Imprimir
        </Button>
        <Link to={`/billing/receipts/${receiptId}?segunda_via=1&imprimir=1`}>
          <Button type="button" variant="secondary">
            Segunda via
          </Button>
        </Link>
        {retorno ? (
          <Link to={decodeURIComponent(retorno)}>
            <Button type="button" variant="primary">
              {decodeURIComponent(retorno).startsWith("/reception/atendimento")
                ? "Continuar: escolher médico →"
                : "Continuar →"}
            </Button>
          </Link>
        ) : (
          <Link to="/reception/atendimento?passo=1">
            <Button type="button" variant="outline">
              Voltar à receção
            </Button>
          </Link>
        )}
      </div>

      <div className="receipt-print-root mx-auto">
        <SauVidaReceiptPrint receiptId={receiptId} segundaVia={segundaVia} />
      </div>
    </div>
  );
}
