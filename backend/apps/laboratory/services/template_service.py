"""Modelos de parâmetros por exame, criados pelo próprio laboratório."""

from apps.laboratory.models import ModeloParametrosExame, PedidoLaboratorial, ResultadoLaboratorial

CAMPOS_MODELO = ("nome", "unidade", "valor_minimo", "valor_maximo")


def _nome_exame(pedido: PedidoLaboratorial) -> str:
    exame = pedido.exames.order_by("id").first()
    return (exame.nome_exame if exame else "").strip()


class LabTemplateService:
    @staticmethod
    def modelo_para_pedido(pedido_id: int) -> dict | None:
        pedido = PedidoLaboratorial.objects.get(pk=pedido_id)
        nome = _nome_exame(pedido)
        if not nome:
            return None
        modelo = ModeloParametrosExame.objects.filter(nome_exame__iexact=nome).first()
        if modelo is None:
            return None
        return {"nome_exame": modelo.nome_exame, "parametros": modelo.parametros}

    @staticmethod
    def guardar_de_resultado(resultado_id: int, user) -> ModeloParametrosExame:
        """Guarda as linhas do resultado (sem valores) como modelo do exame."""
        resultado = ResultadoLaboratorial.objects.select_related("pedido_laboratorial").get(
            pk=resultado_id
        )
        nome = _nome_exame(resultado.pedido_laboratorial)
        if not nome:
            raise ValueError("Este pedido não tem nome de exame.")
        linhas = [
            {campo: getattr(p, campo) for campo in CAMPOS_MODELO}
            for p in resultado.parametros.order_by("ordem", "id")
        ]
        if not linhas:
            raise ValueError("O resultado não tem parâmetros para guardar como modelo.")
        modelo = ModeloParametrosExame.objects.filter(nome_exame__iexact=nome).first()
        if modelo is None:
            modelo = ModeloParametrosExame(nome_exame=nome)
        modelo.parametros = linhas
        modelo.actualizado_por = user
        modelo.save()
        return modelo
