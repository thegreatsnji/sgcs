import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { Panel } from "@/components/dashboards/DashboardKit";
import { Button, useToast } from "@/design-system";
import { TRIAGE_WAITING_KEY, useTriageWaiting } from "@/features/reception/hooks/useTriageWaiting";
import { receptionService } from "@/services/reception";
import { getApiErrorMessage } from "@/utils/api-error";

/** A Receção envia o utente para a triagem de enfermagem, em vez de a fazer no balcão. */
export function SendToTriagePanel({ patientId }: { patientId: number }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [urgente, setUrgente] = useState(false);
  const { data } = useTriageWaiting();
  const actual = data?.find((entry) => entry.patient_id === patientId);

  const send = useMutation({
    mutationFn: receptionService.sendToTriage,
    onSuccess: (entry) => {
      showToast(`${entry.patient_name} está na lista da enfermagem.`, "success");
      void queryClient.invalidateQueries({ queryKey: TRIAGE_WAITING_KEY });
      void navigate("/dashboard/reception");
    },
    onError: (error) => showToast(getApiErrorMessage(error), "error"),
  });

  if (actual) {
    return (
      <Panel
        title="Já está na lista da enfermagem"
        description="Aguarde pela triagem, ou preencha-a abaixo se a fizer na Receção. O utente sai da lista sozinho."
      >
        {null}
      </Panel>
    );
  }

  return (
    <Panel
      title="A enfermagem faz a triagem?"
      description="Envie o utente para a lista da enfermagem. Se fizer a triagem na Receção, preencha abaixo."
    >
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-text">
          <input
            type="checkbox"
            className="h-4 w-4 accent-primary-600"
            checked={urgente}
            onChange={(e) => setUrgente(e.target.checked)}
          />
          Urgente: passa à frente na lista
        </label>
        <Button
          type="button"
          disabled={send.isPending}
          onClick={() => send.mutate({ patient_id: patientId, urgente })}
        >
          Enviar para a enfermagem
        </Button>
      </div>
    </Panel>
  );
}
