import { Link } from "react-router-dom";

import { Button } from "@/design-system";
import { canConfirmArrival } from "@/features/appointments/utils/appointmentActions";
import { buildAtendimentoUrl } from "@/features/reception/constants/atendimentoSteps";
import { usePermissions } from "@/hooks/usePermissions";
import type { Appointment } from "@/types/appointment";

/**
 * Utente marcado para hoje chegou: abre o Atendimento (triagem → pagamento → médico).
 * A triagem liga-se à marcação — não cria segunda consulta — e sugere o médico marcado.
 */
export function ArrivalButton({ appointment }: { appointment: Appointment }) {
  const { hasPermission } = usePermissions();
  if (!hasPermission("reception.create") || !canConfirmArrival(appointment)) return null;
  return (
    <Link to={buildAtendimentoUrl({ passo: 2, paciente: appointment.patient.id })}>
      <Button size="sm" variant="primary">
        Chegou — atender
      </Button>
    </Link>
  );
}
