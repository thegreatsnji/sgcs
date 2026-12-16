"""Modelos de parâmetros por exame, criados pelo próprio laboratório.

Cada linha: nome, unidade e referência — um intervalo (valor_minimo/valor_maximo, qualquer
dos dois pode faltar) ou um texto esperado (referencia, ex.: «Negativo»). Quando homens e
mulheres têm valores diferentes, a linha traz ``por_sexo`` = {"M": {...}, "F": {...}}.
"""

from apps.laboratory.models import ModeloParametrosExame, PedidoLaboratorial, ResultadoLaboratorial

CAMPOS_MODELO = ("nome", "unidade", "valor_minimo", "valor_maximo", "referencia")
LIMITES = ("valor_minimo", "valor_maximo")


def _nome_exame(pedido: PedidoLaboratorial) -> str:
    exame = pedido.exames.order_by("id").first()
    return (exame.nome_exame if exame else "").strip()


def _linha_para_sexo(linha: dict, sexo: str | None) -> dict:
    """Linha pronta a preencher, com os limites do sexo do utente.

    Sem sexo conhecido (ou sem limites para esse sexo) os limites vão em branco: é
    preferível não avaliar do que comparar com os valores errados.
    """
    resolvida = {campo: linha.get(campo, "") for campo in CAMPOS_MODELO}
    por_sexo = linha.get("por_sexo") or {}
    if por_sexo:
        limites = por_sexo.get(sexo or "") or {}
        resolvida.update({campo: limites.get(campo, "") for campo in LIMITES})
    resolvida["depende_do_sexo"] = bool(por_sexo)
    return resolvida


class LabTemplateService:
    @staticmethod
    def modelo_para_pedido(pedido_id: int) -> dict | None:
        pedido = PedidoLaboratorial.objects.select_related("paciente").get(pk=pedido_id)
        nome = _nome_exame(pedido)
        if not nome:
            return None
        modelo = ModeloParametrosExame.objects.filter(nome_exame__iexact=nome).first()
        if modelo is None:
            return None
        sexo = pedido.paciente.gender
        return {
            "nome_exame": modelo.nome_exame,
            "parametros": [_linha_para_sexo(linha, sexo) for linha in modelo.parametros],
        }

    @staticmethod
    def guardar_de_resultado(resultado_id: int, user) -> ModeloParametrosExame:
        """Guarda as linhas do resultado (sem valores) como modelo do exame."""
        resultado = ResultadoLaboratorial.objects.select_related(
            "pedido_laboratorial__paciente"
        ).get(pk=resultado_id)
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

        # Um resultado é de um só utente: nas linhas com valores por sexo só se actualiza o
        # sexo dele, para não apagar nem trocar os valores do outro.
        sexo = resultado.pedido_laboratorial.paciente.gender
        anteriores = {linha.get("nome", "").casefold(): linha for linha in modelo.parametros or []}
        for linha in linhas:
            por_sexo = anteriores.get(linha["nome"].casefold(), {}).get("por_sexo")
            if not por_sexo:
                continue
            por_sexo = dict(por_sexo)
            if sexo in {"M", "F"}:
                por_sexo[sexo] = {campo: linha[campo] for campo in LIMITES}
            linha.update({campo: "" for campo in LIMITES})
            linha["por_sexo"] = por_sexo

        modelo.parametros = linhas
        modelo.actualizado_por = user
        modelo.save()
        return modelo
