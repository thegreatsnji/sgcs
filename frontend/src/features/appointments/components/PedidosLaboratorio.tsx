import type { ComponentProps } from "react";

import { PedidosExames } from "@/features/appointments/components/PedidosExames";
import { appointmentsService } from "@/services/appointments";

type Props = Omit<ComponentProps<typeof PedidosExames>, "textos" | "catalogoKey" | "carregarCatalogo">;

const TEXTOS = {
  titulo: "Pedidos de laboratório",
  explicacao:
    "Os pedidos ficam a aguardar regularização na Receção. O utente paga o exame sem nova triagem; o laboratório só processa depois do pagamento.",
  semCatalogo:
    "Nenhum exame no catálogo. Use texto livre abaixo ou peça à direcção para activar serviços LABORATORIO.",
};

export function PedidosLaboratorio(props: Props) {
  return (
    <PedidosExames
      {...props}
      textos={TEXTOS}
      catalogoKey="laboratory-catalog"
      carregarCatalogo={appointmentsService.getLaboratoryCatalog}
    />
  );
}
