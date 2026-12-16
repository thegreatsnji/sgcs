import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { Input, Modal, useToast } from "@/design-system";
import { pharmacyService, type UrgentMedicine } from "@/services/pharmacy/pharmacy.service";
import { getApiErrorMessage } from "@/utils/api-error";
import { apiDateToIsoDay } from "@/utils/date";

interface EditStockItemModalProps {
  item: UrgentMedicine | null;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Editar um item do stock de urgência: stock mínimo próprio (luvas ≠ adrenalina),
 * unidade, apresentação, validade e observações. A quantidade só muda por movimentos.
 */
export function EditStockItemModal({ item, onClose, onSaved }: EditStockItemModalProps) {
  const { showToast } = useToast();
  const [form, setForm] = useState({
    stock_minimo: "",
    unidade: "",
    forma_apresentacao: "",
    validade: "",
    observacoes: "",
  });

  useEffect(() => {
    if (!item) return;
    setForm({
      stock_minimo: String(item.stock_minimo),
      unidade: item.unidade,
      forma_apresentacao: item.forma_apresentacao,
      validade: apiDateToIsoDay(item.validade),
      observacoes: item.observacoes,
    });
  }, [item]);

  const mutation = useMutation({
    mutationFn: () =>
      pharmacyService.updateItem(item!.id, {
        stock_minimo: Number(form.stock_minimo),
        unidade: form.unidade.trim(),
        forma_apresentacao: form.forma_apresentacao.trim(),
        validade: form.validade || null,
        observacoes: form.observacoes.trim(),
      }),
    onSuccess: () => {
      showToast("Item actualizado.", "success");
      onSaved();
      onClose();
    },
    onError: (e) => showToast(getApiErrorMessage(e), "error"),
  });

  const minimo = Number(form.stock_minimo);
  const minimoValido = form.stock_minimo !== "" && Number.isInteger(minimo) && minimo >= 0;

  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      title={item ? `Editar — ${item.nome}` : "Editar item"}
      description="A quantidade em stock não muda aqui: use Contagem, Entrada, Saída ou Perda."
      cancelLabel="Cancelar"
      confirmLabel={mutation.isPending ? "A guardar…" : "Guardar"}
      onConfirm={() => {
        if (!minimoValido) {
          showToast("Indique um stock mínimo (número inteiro, 0 ou mais).", "error");
          return;
        }
        if (!mutation.isPending) mutation.mutate();
      }}
    >
      <div className="space-y-3">
        <Input
          label="Stock mínimo *"
          type="number"
          min={0}
          hint="Abaixo deste número o item aparece em «Stock baixo»"
          value={form.stock_minimo}
          onChange={(e) => setForm((f) => ({ ...f, stock_minimo: e.target.value }))}
        />
        <Input
          label="Unidade"
          placeholder="Ex.: ampola, frasco, caixa, unidade"
          value={form.unidade}
          onChange={(e) => setForm((f) => ({ ...f, unidade: e.target.value }))}
        />
        <Input
          label="Apresentação"
          placeholder="Ex.: 1 mg/ml"
          value={form.forma_apresentacao}
          onChange={(e) => setForm((f) => ({ ...f, forma_apresentacao: e.target.value }))}
        />
        <Input
          label="Validade (opcional)"
          type="date"
          value={form.validade}
          onChange={(e) => setForm((f) => ({ ...f, validade: e.target.value }))}
        />
        <Input
          label="Observações"
          value={form.observacoes}
          onChange={(e) => setForm((f) => ({ ...f, observacoes: e.target.value }))}
        />
      </div>
    </Modal>
  );
}
