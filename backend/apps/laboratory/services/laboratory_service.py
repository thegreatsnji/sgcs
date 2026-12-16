"""Serviços do módulo de laboratório."""

from django.db import transaction
from django.utils import timezone

from apps.appointments.constants import PedidoLaboratorioEstadoFaturacao
from apps.audit_logs.models import AuditAction
from apps.audit_logs.services import AuditService
from apps.laboratory.billing import ensure_pode_processar
from apps.laboratory.constants import (
    COLLECTION_QUEUE_STATUSES,
    DEFAULT_EXAM_CATEGORY,
    EXAM_CATEGORY_LABELS,
    PENDING_STATUSES,
    PedidoLaboratorialEstado,
    ResultadoLaboratorialEstado,
)
from apps.reception.constants import QueuePriority
from apps.laboratory.models import ExameLaboratorial, PedidoLaboratorial
from apps.laboratory.ordering import priority_order_case
from apps.laboratory.services.number_service import LaboratoryNumberService
from apps.laboratory.validators import validate_pedido_editavel, validate_transicao


class LaboratoryService:
    @staticmethod
    def _base_queryset():
        return (
            PedidoLaboratorial.objects.select_related(
                "paciente",
                "medico",
                "consulta",
                "pedido_consulta",
                "pedido_consulta__servico",
                "servico",
            )
            .prefetch_related("exames", "resultado")
        )

    @staticmethod
    def _log(action, user, request, pedido, description, metadata=None):
        AuditService.log(
            action=action,
            description=description,
            user=user,
            request=request,
            resource_type="laboratory_order",
            resource_id=str(pedido.pk),
            metadata=metadata
            or {
                "numero_pedido": pedido.numero_pedido,
                "patient_id": pedido.paciente_id,
            },
        )

    @staticmethod
    def _sync_exames_estado(pedido: PedidoLaboratorial, estado: str) -> None:
        pedido.exames.update(estado=estado, updated_at=timezone.now())

    @staticmethod
    def _categoria_do_exame(servico_id: int | None, nome: str) -> str:
        """Secção do exame, segundo o catálogo de exames das Configurações."""
        from apps.settings.models import TipoExameLaboratorio

        tipos = TipoExameLaboratorio.objects.all()
        tipo = tipos.filter(servico_id=servico_id).first() if servico_id else None
        tipo = tipo or tipos.filter(nome__iexact=(nome or "").strip()).first()
        if tipo and tipo.categoria in EXAM_CATEGORY_LABELS:
            return tipo.categoria
        return DEFAULT_EXAM_CATEGORY

    @staticmethod
    @transaction.atomic
    def criar_de_pedido_consulta(pedido_consulta, user=None) -> PedidoLaboratorial:
        """Cria pedido laboratorial a partir de um PedidoLaboratorio da consulta."""
        if hasattr(pedido_consulta, "pedido_laboratorial"):
            return pedido_consulta.pedido_laboratorial

        consulta = pedido_consulta.consulta
        pedido = PedidoLaboratorial.objects.create(
            numero_pedido=LaboratoryNumberService.generate(),
            consulta=consulta,
            paciente=consulta.patient,
            medico=consulta.doctor,
            pedido_consulta=pedido_consulta,
            prioridade=pedido_consulta.prioridade,
            observacoes=pedido_consulta.observacoes,
            estado=PedidoLaboratorialEstado.PENDENTE,
            registado_por=user or pedido_consulta.solicitado_por,
        )
        ExameLaboratorial.objects.create(
            pedido=pedido,
            nome_exame=pedido_consulta.tipo_exame,
            categoria=LaboratoryService._categoria_do_exame(
                pedido_consulta.servico_id, pedido_consulta.tipo_exame
            ),
            estado=PedidoLaboratorialEstado.PENDENTE,
        )
        return pedido

    @staticmethod
    @transaction.atomic
    def criar_exames_directos(
        patient_id: int,
        servico_ids: list[int],
        user,
        *,
        prioridade: str = QueuePriority.NORMAL,
        medico_externo: str = "",
        observacoes: str = "",
        request=None,
    ) -> list[PedidoLaboratorial]:
        """Exame directo (walk-in): utente vem só ao laboratório, sem consulta.

        Um pedido por exame (como nos pedidos da consulta). Fica a aguardar
        regularização na Receção antes de o laboratório poder processar.
        """
        from apps.billing.models import Servico
        from apps.patients.services.patient_service import PatientService

        if not servico_ids:
            raise ValueError("Seleccione pelo menos um exame do catálogo.")
        try:
            patient = PatientService.get_active_queryset().get(pk=patient_id)
        except Exception as exc:
            raise ValueError("Utente não encontrado.") from exc

        servicos = {
            s.pk: s
            for s in Servico.objects.filter(
                pk__in=servico_ids, categoria="LABORATORIO", activo=True
            )
        }
        missing = [sid for sid in servico_ids if sid not in servicos]
        if missing:
            raise ValueError("Exame inválido ou inactivo no catálogo de laboratório.")

        pedidos = []
        for servico_id in dict.fromkeys(servico_ids):
            servico = servicos[servico_id]
            pedido = PedidoLaboratorial.objects.create(
                numero_pedido=LaboratoryNumberService.generate(),
                consulta=None,
                paciente=patient,
                medico=None,
                servico=servico,
                medico_externo=medico_externo.strip(),
                estado_faturacao=PedidoLaboratorioEstadoFaturacao.AGUARDA_REGULARIZACAO,
                prioridade=prioridade,
                observacoes=observacoes.strip(),
                estado=PedidoLaboratorialEstado.PENDENTE,
                registado_por=user,
            )
            ExameLaboratorial.objects.create(
                pedido=pedido,
                nome_exame=servico.nome,
                categoria=LaboratoryService._categoria_do_exame(servico.pk, servico.nome),
                estado=PedidoLaboratorialEstado.PENDENTE,
            )
            LaboratoryService._log(
                AuditAction.PEDIDO_LABORATORIO_DIRECTO,
                user,
                request,
                pedido,
                f"Exame directo {servico.nome} — {patient.full_name} ({pedido.numero_pedido}).",
            )
            pedidos.append(pedido)
        return pedidos

    @staticmethod
    @transaction.atomic
    def marcar_directo_regularizado(pedido_id: int) -> tuple[PedidoLaboratorial, bool]:
        """Receção cobrou o exame directo. Devolve (pedido, já_estava_regularizado)."""
        pedido = PedidoLaboratorial.objects.select_for_update(of=("self",)).get(
            pk=pedido_id, consulta__isnull=True
        )
        if pedido.estado == PedidoLaboratorialEstado.CANCELADO:
            raise ValueError("Este pedido foi cancelado.")
        already = pedido.estado_faturacao == PedidoLaboratorioEstadoFaturacao.REGULARIZADO
        if not already:
            pedido.estado_faturacao = PedidoLaboratorioEstadoFaturacao.REGULARIZADO
            pedido.save(update_fields=["estado_faturacao", "updated_at"])
        return pedido, already

    @staticmethod
    @transaction.atomic
    def cancelar_pedido(pedido_id: int, user, motivo: str, request=None) -> PedidoLaboratorial:
        """Pedido errado, amostra inválida ou exame não realizado."""
        motivo = (motivo or "").strip()
        if not motivo:
            raise ValueError("Indique o motivo do cancelamento.")
        pedido = (
            PedidoLaboratorial.objects.select_for_update(of=("self",))
            .select_related("pedido_consulta")
            .get(pk=pedido_id)
        )
        if pedido.estado in {PedidoLaboratorialEstado.CANCELADO, PedidoLaboratorialEstado.CONCLUIDO}:
            raise ValueError("Não é possível cancelar um pedido concluído ou já cancelado.")
        resultado = getattr(pedido, "resultado", None)
        if resultado is not None and resultado.estado in {
            ResultadoLaboratorialEstado.VALIDADO,
            ResultadoLaboratorialEstado.ENTREGUE,
        }:
            raise ValueError("Não é possível cancelar: o resultado já foi validado.")

        now = timezone.now()
        pedido.estado = PedidoLaboratorialEstado.CANCELADO
        pedido.motivo_cancelamento = motivo
        pedido.data_cancelamento = now
        update_fields = ["estado", "motivo_cancelamento", "data_cancelamento", "updated_at"]
        # Ainda por cobrar: sai da lista «Exames a regularizar» da Receção.
        if pedido.estado_faturacao == PedidoLaboratorioEstadoFaturacao.AGUARDA_REGULARIZACAO:
            pedido.estado_faturacao = PedidoLaboratorioEstadoFaturacao.NAO_APLICAVEL
            update_fields.append("estado_faturacao")
        pedido.save(update_fields=update_fields)
        LaboratoryService._sync_exames_estado(pedido, PedidoLaboratorialEstado.CANCELADO)

        if pedido.pedido_consulta_id:
            from apps.appointments.constants import PedidoEstado as ConsultaPedidoEstado

            pedido_consulta = pedido.pedido_consulta
            pedido_consulta.estado = ConsultaPedidoEstado.CANCELADO
            fields = ["estado", "updated_at"]
            if pedido_consulta.estado_faturacao == PedidoLaboratorioEstadoFaturacao.AGUARDA_REGULARIZACAO:
                pedido_consulta.estado_faturacao = PedidoLaboratorioEstadoFaturacao.NAO_APLICAVEL
                fields.append("estado_faturacao")
            pedido_consulta.save(update_fields=fields)

        LaboratoryService._log(
            AuditAction.PEDIDO_LABORATORIO_CANCELADO,
            user,
            request,
            pedido,
            f"Pedido {pedido.numero_pedido} cancelado — {motivo}",
            metadata={
                "numero_pedido": pedido.numero_pedido,
                "patient_id": pedido.paciente_id,
                "motivo": motivo,
            },
        )
        return pedido

    @staticmethod
    def listar_pendentes():
        return (
            LaboratoryService._base_queryset()
            .filter(estado__in=PENDING_STATUSES)
            .annotate(_prio=priority_order_case())
            .order_by("_prio", "data_pedido")
        )

    @staticmethod
    def listar_do_dia(*, day=None):
        target = day or timezone.localdate()
        return (
            LaboratoryService._base_queryset()
            .filter(data_pedido__date=target)
            .annotate(_prio=priority_order_case())
            .order_by("_prio", "-data_pedido")
        )

    @staticmethod
    def fila_colheitas():
        return (
            LaboratoryService._base_queryset()
            .filter(estado__in=COLLECTION_QUEUE_STATUSES)
            .annotate(_prio=priority_order_case())
            .order_by("_prio", "data_pedido")
        )

    @staticmethod
    @transaction.atomic
    def receber_pedido(pedido_id: int, user, request=None) -> PedidoLaboratorial:
        pedido = PedidoLaboratorial.objects.select_for_update(of=("self",)).get(pk=pedido_id)
        validate_transicao(
            pedido.estado,
            {PedidoLaboratorialEstado.PENDENTE},
            "receber o pedido",
        )
        now = timezone.now()
        pedido.estado = PedidoLaboratorialEstado.RECEBIDO
        pedido.data_rececao = now
        pedido.save(update_fields=["estado", "data_rececao", "updated_at"])
        LaboratoryService._sync_exames_estado(pedido, PedidoLaboratorialEstado.RECEBIDO)

        LaboratoryService._log(
            AuditAction.PEDIDO_LABORATORIO_RECEBIDO,
            user,
            request,
            pedido,
            f"Pedido {pedido.numero_pedido} recebido no laboratório.",
        )
        return pedido

    @staticmethod
    @transaction.atomic
    def registar_colheita(pedido_id: int, user, request=None) -> PedidoLaboratorial:
        pedido = PedidoLaboratorial.objects.select_for_update(of=("self",)).get(pk=pedido_id)
        validate_transicao(
            pedido.estado,
            {PedidoLaboratorialEstado.RECEBIDO, PedidoLaboratorialEstado.AGUARDANDO_COLHEITA},
            "registar colheita",
        )
        now = timezone.now()
        pedido.estado = PedidoLaboratorialEstado.AGUARDANDO_COLHEITA
        pedido.data_colheita = now
        pedido.save(update_fields=["estado", "data_colheita", "updated_at"])
        LaboratoryService._sync_exames_estado(pedido, PedidoLaboratorialEstado.AGUARDANDO_COLHEITA)

        LaboratoryService._log(
            AuditAction.COLHEITA_REALIZADA,
            user,
            request,
            pedido,
            f"Colheita registada — pedido {pedido.numero_pedido}.",
        )
        return pedido

    @staticmethod
    @transaction.atomic
    def iniciar_processamento(pedido_id: int, user, request=None) -> PedidoLaboratorial:
        pedido = (
            PedidoLaboratorial.objects.select_for_update(of=("self",))
            .select_related("pedido_consulta")
            .get(pk=pedido_id)
        )
        validate_transicao(
            pedido.estado,
            {
                PedidoLaboratorialEstado.RECEBIDO,
                PedidoLaboratorialEstado.AGUARDANDO_COLHEITA,
            },
            "iniciar processamento",
        )
        ensure_pode_processar(pedido)
        pedido.estado = PedidoLaboratorialEstado.EM_PROCESSAMENTO
        pedido.save(update_fields=["estado", "updated_at"])
        LaboratoryService._sync_exames_estado(pedido, PedidoLaboratorialEstado.EM_PROCESSAMENTO)

        LaboratoryService._log(
            AuditAction.EXAME_INICIADO,
            user,
            request,
            pedido,
            f"Processamento iniciado — pedido {pedido.numero_pedido}.",
        )
        return pedido

    @staticmethod
    @transaction.atomic
    def concluir_exame(pedido_id: int, user, request=None) -> PedidoLaboratorial:
        """Marca processamento técnico do pedido lab como concluído.

        O pedido clínico (`PedidoLaboratorio.estado`) só passa a CONCLUIDO
        quando o resultado é validado — evita 'Concluído' prematuro.
        """
        pedido = PedidoLaboratorial.objects.select_for_update(of=("self",)).get(pk=pedido_id)
        validate_transicao(
            pedido.estado,
            {PedidoLaboratorialEstado.EM_PROCESSAMENTO},
            "concluir exame",
        )
        now = timezone.now()
        pedido.estado = PedidoLaboratorialEstado.CONCLUIDO
        pedido.data_conclusao = now
        pedido.save(update_fields=["estado", "data_conclusao", "updated_at"])
        LaboratoryService._sync_exames_estado(pedido, PedidoLaboratorialEstado.CONCLUIDO)

        LaboratoryService._log(
            AuditAction.EXAME_CONCLUIDO,
            user,
            request,
            pedido,
            f"Processamento técnico concluído — pedido {pedido.numero_pedido}.",
        )
        return pedido

    @staticmethod
    @transaction.atomic
    def actualizar_pedido(
        pedido_id: int,
        user,
        *,
        observacoes: str | None = None,
        prioridade: str | None = None,
        request=None,
    ) -> PedidoLaboratorial:
        pedido = PedidoLaboratorial.objects.select_for_update(of=("self",)).get(pk=pedido_id)
        validate_pedido_editavel(pedido.estado)

        update_fields = ["updated_at"]
        if observacoes is not None:
            pedido.observacoes = observacoes
            update_fields.append("observacoes")
        if prioridade is not None:
            pedido.prioridade = prioridade
            update_fields.append("prioridade")
        pedido.save(update_fields=update_fields)
        return pedido

    @staticmethod
    def get_dashboard_summary() -> dict:
        from apps.laboratory.services.laboratory_result_service import LaboratoryResultService

        today = timezone.localdate()
        qs_hoje = PedidoLaboratorial.objects.filter(data_pedido__date=today)
        pendentes = PedidoLaboratorial.objects.filter(estado__in=PENDING_STATUSES).count()
        em_processamento = PedidoLaboratorial.objects.filter(
            estado=PedidoLaboratorialEstado.EM_PROCESSAMENTO
        ).count()
        concluidos_hoje = qs_hoje.filter(estado=PedidoLaboratorialEstado.CONCLUIDO).count()

        concluidos = PedidoLaboratorial.objects.filter(
            estado=PedidoLaboratorialEstado.CONCLUIDO,
            data_rececao__isnull=False,
            data_conclusao__isnull=False,
        ).order_by("-data_conclusao")[:50]

        tempos = []
        for p in concluidos:
            delta = p.data_conclusao - p.data_rececao
            tempos.append(delta.total_seconds() / 60)
        tempo_medio = round(sum(tempos) / len(tempos), 1) if tempos else 0

        return {
            "indicadores": {
                "pedidos_pendentes": pendentes,
                "em_processamento": em_processamento,
                "concluidos_hoje": concluidos_hoje,
                "tempo_medio_minutos": tempo_medio,
            },
            "cards": {
                "pending": pendentes,
                "in_progress": em_processamento,
                "completed_today": concluidos_hoje,
                "avg_time_minutes": tempo_medio,
            },
            "resultados": LaboratoryResultService.get_dashboard_resultados(),
        }
