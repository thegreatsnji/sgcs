import type { ComponentProps } from "react";

import { PedidosExames } from "@/features/appointments/components/PedidosExames";
import { appointmentsService } from "@/services/appointments";

type Props = Omit<ComponentProps<typeof PedidosExames>, "textos" | "catalogoKey" | "carregarCatalogo">;

const TEXTOS = {
  titulo: "Pedidos de imagiologia",
  explicacao:
    "O pedido aparece logo na Receção. O utente paga sem nova triagem e aqui passa a «Regularizado». Faça o exame depois disso.",
  semCatalogo:
    "Nenhuma ecografia no catálogo. Use o texto livre abaixo; a Receção escolhe o serviço ao cobrar.",
};

export function PedidosImagiologia(props: Props) {
  return (
    <PedidosExames
      {...props}
      textos={TEXTOS}
      catalogoKey="imaging-catalog"
      carregarCatalogo={appointmentsService.getImagingCatalog}
    />
  );
}
