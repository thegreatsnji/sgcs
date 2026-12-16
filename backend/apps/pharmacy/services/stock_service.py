from django.db import transaction
from django.db.models import Exists, Max, OuterRef, Q

from apps.audit_logs.models import AuditAction
from apps.audit_logs.services import AuditService
from apps.pharmacy.constants import OrigemMovimentoStock, TipoMovimentoStockUrgencia
from apps.pharmacy.models import MedicamentoUrgencia, MovimentoStockUrgencia
from apps.pharmacy.status import item_expirado


class StockUrgenciaError(Exception):
    pass


AUDIT_BY_TYPE = {
    TipoMovimentoStockUrgencia.ENTRADA: AuditAction.STOCK_ENTRADA,
    TipoMovimentoStockUrgencia.SAIDA: AuditAction.STOCK_SAIDA,
    TipoMovimentoStockUrgencia.AJUSTE: AuditAction.STOCK_AJUSTE,
    TipoMovimentoStockUrgencia.PERDA_EXPIRACAO: AuditAction.STOCK_PERDA_EXPIRACAO,
}

ORIGENS_STOCK_INICIAL = {
    OrigemMovimentoStock.STOCK_INICIAL,
    OrigemMovimentoStock.STOCK_INICIAL_CLINICA,
}


class StockUrgenciaService:
    @staticmethod
    def proximo_codigo() -> str:
        last = MedicamentoUrgencia.objects.aggregate(m=Max("id"))["m"] or 0
        return f"STK-{last + 1:05d}"

    @staticmethod
    def encontrar_duplicado(*, nome: str, forma_apresentacao: str = "", exclude_pk=None):
        qs = MedicamentoUrgencia.objects.filter(
            nome__iexact=nome.strip(),
            forma_apresentacao__iexact=(forma_apresentacao or "").strip(),
        )
        if exclude_pk:
            qs = qs.exclude(pk=exclude_pk)
        return qs.first()

    @staticmethod
    def stock_inicial_ja_definido(medicamento: MedicamentoUrgencia) -> bool:
        return medicamento.movimentos.filter(origem__in=ORIGENS_STOCK_INICIAL).exists()

    @staticmethod
    def filtro_por_confirmar() -> Q:
        """Igual a ``stock_inicial_por_confirmar``, para querysets: a zero e nunca contado."""
        movimentos = MovimentoStockUrgencia.objects.filter(medicamento=OuterRef("pk"))
        return Q(quantidade_stock=0) & ~Exists(movimentos)

    @staticmethod
    def stock_inicial_por_confirmar(medicamento: MedicamentoUrgencia) -> bool:
        if StockUrgenciaService.stock_inicial_ja_definido(medicamento):
            return False
        if medicamento.quantidade_stock > 0:
            return False
        # Qualquer movimento conta, incluindo uma contagem que confirmou zero.
        return not medicamento.movimentos.exists()

    @staticmethod
    @transaction.atomic
    def criar_item(
        *,
        nome: str,
        categoria: str,
        unidade: str,
        quantidade_inicial: int = 0,
        forma_apresentacao: str = "",
        stock_minimo: int = 5,
        validade=None,
        preco_referencia_fcfa=None,
        observacoes: str = "",
        quantidade_texto_original: str = "",
        codigo: str = "",
        operador=None,
        request=None,
        origem: str = OrigemMovimentoStock.STOCK_INICIAL,
        permitir_duplicado: bool = False,
    ) -> MedicamentoUrgencia:
        if quantidade_inicial < 0:
            raise StockUrgenciaError("A quantidade inicial não pode ser negativa.")
        if not permitir_duplicado:
            dup = StockUrgenciaService.encontrar_duplicado(
                nome=nome, forma_apresentacao=forma_apresentacao or ""
            )
            if dup:
                raise StockUrgenciaError(
                    f"Já existe um item semelhante: {dup.nome} ({dup.codigo})."
                )
        item = MedicamentoUrgencia.objects.create(
            codigo=(codigo or StockUrgenciaService.proximo_codigo()).strip(),
            nome=nome.strip(),
            forma_apresentacao=(forma_apresentacao or "").strip(),
            categoria=categoria,
            unidade=(unidade or "unidade").strip(),
            quantidade_stock=0,
            stock_minimo=max(0, stock_minimo),
            validade=validade,
            preco_referencia_fcfa=preco_referencia_fcfa,
            quantidade_texto_original=(quantidade_texto_original or "").strip(),
            observacoes=(observacoes or "").strip(),
        )
        if quantidade_inicial > 0:
            StockUrgenciaService.registar_movimento(
                item,
                tipo=TipoMovimentoStockUrgencia.ENTRADA,
                quantidade=quantidade_inicial,
                motivo="Stock inicial",
                operador=operador,
                origem=origem,
                request=request,
            )
        AuditService.log(
            action=AuditAction.STOCK_ITEM_CRIADO,
            user=operador,
            request=request,
            description=f"Item de stock criado: {item.nome} ({item.codigo}).",
            resource_type="stock_urgencia",
            resource_id=item.pk,
            metadata={"codigo": item.codigo, "quantidade_inicial": quantidade_inicial},
        )
        item.refresh_from_db()
        return item

    @staticmethod
    @transaction.atomic
    def definir_stock_inicial(
        medicamento: MedicamentoUrgencia,
        *,
        quantidade: int,
        stock_minimo: int | None = None,
        validade=None,
        unidade: str | None = None,
        operador=None,
        request=None,
    ) -> MovimentoStockUrgencia:
        locked = MedicamentoUrgencia.objects.select_for_update().get(pk=medicamento.pk)
        if StockUrgenciaService.stock_inicial_ja_definido(locked):
            raise StockUrgenciaError("O stock inicial já foi definido para este item.")
        if locked.quantidade_stock > 0 or locked.movimentos.filter(
            tipo=TipoMovimentoStockUrgencia.ENTRADA
        ).exists():
            raise StockUrgenciaError(
                "Já existe quantidade ou entradas. Use Entrada ou Ajuste."
            )
        if quantidade <= 0:
            raise StockUrgenciaError("Indique uma quantidade inicial superior a zero.")

        update_fields = ["updated_at"]
        if stock_minimo is not None:
            locked.stock_minimo = max(0, stock_minimo)
            update_fields.append("stock_minimo")
        if validade is not None:
            locked.validade = validade
            update_fields.append("validade")
        if unidade is not None and unidade.strip():
            locked.unidade = unidade.strip()
            update_fields.append("unidade")
        locked.save(update_fields=update_fields)

        return StockUrgenciaService.registar_movimento(
            locked,
            tipo=TipoMovimentoStockUrgencia.ENTRADA,
            quantidade=quantidade,
            motivo="Stock inicial",
            operador=operador,
            origem=OrigemMovimentoStock.STOCK_INICIAL,
            request=request,
        )

    @staticmethod
    @transaction.atomic
    def registar_contagem(
        medicamento: MedicamentoUrgencia,
        *,
        quantidade: int,
        motivo: str = "",
        operador=None,
        request=None,
        **campos,
    ) -> MovimentoStockUrgencia | None:
        """Contagem física: o stock passa a ser o que foi contado (0 incluído).

        Serve para confirmar o stock inicial e para corrigir depois. ``validade`` só muda se for
        enviada. Sem diferença num item já confirmado, não cria movimento.
        """
        locked = MedicamentoUrgencia.objects.select_for_update().get(pk=medicamento.pk)
        if "validade" in campos and campos["validade"] != locked.validade:
            locked.validade = campos["validade"]
            locked.save(update_fields=["validade", "updated_at"])
        por_confirmar = StockUrgenciaService.stock_inicial_por_confirmar(locked)
        if quantidade == locked.quantidade_stock and not por_confirmar:
            return None
        inicial = por_confirmar and quantidade > 0
        return StockUrgenciaService.registar_movimento(
            locked,
            tipo=TipoMovimentoStockUrgencia.ENTRADA if inicial else TipoMovimentoStockUrgencia.AJUSTE,
            quantidade=quantidade,
            motivo=(motivo or "").strip() or ("Stock inicial" if inicial else "Contagem física"),
            operador=operador,
            origem=OrigemMovimentoStock.STOCK_INICIAL if por_confirmar else OrigemMovimentoStock.MANUAL,
            request=request,
        )

    @staticmethod
    @transaction.atomic
    def registar_movimento(
        medicamento: MedicamentoUrgencia,
        *,
        tipo: str,
        quantidade: int,
        motivo: str = "",
        operador=None,
        origem: str = OrigemMovimentoStock.MANUAL,
        paciente=None,
        consulta=None,
        request=None,
    ) -> MovimentoStockUrgencia:
        locked = MedicamentoUrgencia.objects.select_for_update().get(pk=medicamento.pk)
        if tipo == TipoMovimentoStockUrgencia.SAIDA and item_expirado(validade=locked.validade):
            raise StockUrgenciaError(
                "Este item está expirado e não pode ser utilizado."
            )
        if tipo == TipoMovimentoStockUrgencia.AJUSTE and not (motivo or "").strip():
            raise StockUrgenciaError("Indique o motivo do ajuste.")
        if tipo == TipoMovimentoStockUrgencia.PERDA_EXPIRACAO and not (motivo or "").strip():
            raise StockUrgenciaError("Indique o motivo da perda ou expiração.")

        antes = locked.quantidade_stock
        if tipo == TipoMovimentoStockUrgencia.ENTRADA:
            if quantidade <= 0:
                raise StockUrgenciaError("A quantidade deve ser superior a zero.")
            depois = antes + quantidade
            delta = quantidade
        elif tipo in {TipoMovimentoStockUrgencia.SAIDA, TipoMovimentoStockUrgencia.PERDA_EXPIRACAO}:
            if quantidade <= 0:
                raise StockUrgenciaError("A quantidade deve ser superior a zero.")
            if quantidade > antes:
                raise StockUrgenciaError("Stock insuficiente. Não é permitido stock negativo.")
            depois = antes - quantidade
            delta = quantidade
        elif tipo == TipoMovimentoStockUrgencia.AJUSTE:
            depois = quantidade
            if depois < 0:
                raise StockUrgenciaError("O ajuste não pode resultar em stock negativo.")
            delta = abs(depois - antes)
        else:
            raise StockUrgenciaError("Tipo de movimento inválido.")

        locked.quantidade_stock = depois
        locked.save(update_fields=["quantidade_stock", "updated_at"])

        mov = MovimentoStockUrgencia.objects.create(
            medicamento=locked,
            tipo=tipo,
            quantidade=delta,
            quantidade_antes=antes,
            quantidade_depois=depois,
            motivo=(motivo or "").strip(),
            origem=origem,
            operador=operador,
            paciente=paciente,
            consulta=consulta,
        )
        AuditService.log(
            action=AUDIT_BY_TYPE[tipo],
            user=operador,
            request=request,
            description=f"{tipo} de {delta} em {locked.nome} ({antes} → {depois}).",
            resource_type="stock_urgencia",
            resource_id=locked.pk,
            metadata={
                "movimento_id": mov.pk,
                "tipo": tipo,
                "quantidade": delta,
                "antes": antes,
                "depois": depois,
                "paciente_id": getattr(paciente, "pk", None),
            },
        )
        medicamento.quantidade_stock = depois
        return mov
