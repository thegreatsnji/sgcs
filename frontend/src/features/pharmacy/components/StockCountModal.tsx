import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { Input, Modal, useToast } from "@/design-system";
import { pharmacyService, type UrgentMedicine } from "@/services/pharmacy/pharmacy.service";
import { getApiErrorMessage } from "@/utils/api-error";
import { apiDateToIsoDay } from "@/utils/date";

interface StockCountModalProps {
  item: UrgentMedicine | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Contagem física: escrever quantas unidades existem (0 incluído). Serve para confirmar e para corrigir. */
export function StockCountModal({ item, onClose, onSaved }: StockCountModalProps) {
  const { showToast } = useToast();
  const [quantidade, setQuantidade] = useState("");
  const [validade, setValidade] = useState("");
  const [observacao, setObservacao] = useState("");

  useEffect(() => {
    if (!item) return;
    // Por confirmar: campo vazio, para ninguém confirmar zero sem querer.
    setQuantidade(item.stock_inicial_por_confirmar ? "" : String(item.quantidade_stock));
    setValidade(apiDateToIsoDay(item.validade));
    setObservacao("");
  }, [item]);

  const mutation = useMutation({
    mutationFn: () =>
      pharmacyService.registerCount(item!.id, {
        quantidade: Number(quantidade),
        validade: validade || null,
        motivo: observacao.trim(),
      }),
    onSuccess: () => {
      showToast(`Contagem guardada: ${item?.nome} — ${Number(quantidade)}.`, "success");
      onSaved();
      onClose();
    },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  const guardar = () => {
    if (!/^\d{1,6}$/.test(quantidade.trim())) {
      showToast("Escreva a quantidade contada (número inteiro, 0 ou mais).", "error");
      return;
    }
    if (!mutation.isPending) mutation.mutate();
  };

  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      title={item ? `Contagem — ${item.nome}` : "Contagem"}
      description={
        item?.stock_inicial_por_confirmar
          ? "Conte unidades individuais, não caixas. Se não houver nenhuma, escreva 0."
          : `No sistema: ${item?.quantidade_stock ?? 0}. Escreva a quantidade que existe agora.`
      }
      cancelLabel="Cancelar"
      confirmLabel={mutation.isPending ? "A guardar…" : "Guardar contagem"}
      onConfirm={guardar}
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          guardar();
        }}
      >
        <Input
          label={`Quantidade contada${item ? ` (${item.unidade})` : ""} *`}
          type="number"
          inputMode="numeric"
          min={0}
          value={quantidade}
          onChange={(e) => setQuantidade(e.target.value)}
          autoFocus
        />
        <Input
          label="Validade (opcional)"
          hint="Se houver várias, a que termina primeiro"
          type="date"
          value={validade}
          onChange={(e) => setValidade(e.target.value)}
        />
        <Input
          label="Observação (opcional)"
          value={observacao}
          maxLength={255}
          onChange={(e) => setObservacao(e.target.value)}
        />
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
