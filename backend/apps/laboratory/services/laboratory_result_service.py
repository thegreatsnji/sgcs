"""Serviço de resultados laboratoriais."""

from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.audit_logs.models import AuditAction
from apps.audit_logs.services import AuditService
from apps.authentication.models import UserRole
from apps.laboratory.constants import (
    ALLOWED_ATTACHMENT_MIMES,
    InterpretacaoParametro,
    PedidoLaboratorialEstado,
    ResultadoLaboratorialEstado,
    TipoAnexoResultado,
)
from apps.laboratory.models import (
    AnexoResultado,
    ParametroResultado,
    PedidoLaboratorial,
    ResultadoCorreccao,
    ResultadoLaboratorial,
)
from apps.laboratory.services.cache_service import LaboratoryCacheService
from apps.patients.constants import HistoryEventType
from apps.patients.services.history_service import PatientHistoryService
from core.events.event_bus import event_bus
from core.events.events import EventNames


class LaboratoryResultService:
    @staticmethod
    def _log(action, user, request, resultado, description, metadata=None):
        AuditService.log(
            action=action,
            user=user,
            request=request,
            description=description,
            resource_type="laboratory_result",
            resource_id=str(resultado.pk),
            metadata=metadata
            or {
                "pedido_id": resultado.pedido_laboratorial_id,
                "numero_pedido": resultado.pedido_laboratorial.numero_pedido,
            },
        )

    @staticmethod
    def _ensure_laboratorio(user) -> None:
        if user.is_superuser or user.role == UserRole.ADMINISTRADOR:
            return
        if user.role != UserRole.LABORATORIO:
            raise ValueError("Apenas utilizadores de laboratório podem efectuar esta acção.")

    @staticmethod
    def _calcular_interpretacao(valor: str, minimo: str, maximo: str) -> str:
        if not valor or not minimo or not maximo:
            return InterpretacaoParametro.NORMAL
        try:
            v = Decimal(str(valor).replace(",", "."))
            lo = Decimal(str(minimo).replace(",", "."))
            hi = Decimal(str(maximo).replace(",", "."))
        except (InvalidOperation, ValueError):
            return InterpretacaoParametro.NORMAL
        if v < lo:
            return InterpretacaoParametro.BAIXO
        if v > hi:
            return InterpretacaoParametro.ALTO
        return InterpretacaoParametro.NORMAL

    @staticmethod
    def listar_resultados(user=None):
        queryset = (
            ResultadoLaboratorial.objects.select_related(
                "pedido_laboratorial",
                "pedido_laboratorial__paciente",
                "pedido_laboratorial__medico",
                "responsavel",
                "validado_por",
            )
            .prefetch_related("parametros", "anexos__ficheiro", "correccoes__aberta_por", "correccoes__concluida_por")
            .order_by("-created_at")
        )
        if (
            user is not None
            and getattr(user, "role", None) == UserRole.MEDICO
            and not getattr(user, "is_superuser", False)
        ):
            # Médico: só validados — ou em correcção (vê os valores anteriores com aviso).
            queryset = queryset.filter(
                Q(
                    estado__in=[
                        ResultadoLaboratorialEstado.VALIDADO,
                        ResultadoLaboratorialEstado.ENTREGUE,
                    ]
                )
                | Q(em_correccao=True)
            )
        return queryset

    @staticmethod
    @transaction.atomic
    def criar_resultado(pedido_id: int, user, *, observacoes: str = "", conclusao: str = "", request=None):
        LaboratoryResultService._ensure_laboratorio(user)
        pedido = PedidoLaboratorial.objects.select_for_update(of=("self",)).select_related("consulta", "paciente").get(
            pk=pedido_id
        )
        if pedido.estado not in {
            PedidoLaboratorialEstado.EM_PROCESSAMENTO,
            PedidoLaboratorialEstado.CONCLUIDO,
        }:
            raise ValueError("O pedido deve estar em processamento para registar resultados.")
        if hasattr(pedido, "resultado"):
            raise ValueError("Já existe um resultado para este pedido.")

        now = timezone.now()
        resultado = ResultadoLaboratorial.objects.create(
            pedido_laboratorial=pedido,
            estado=ResultadoLaboratorialEstado.RESULTADO_PENDENTE,
            responsavel=user,
            data_resultado=now,
            observacoes=observacoes,
            conclusao=conclusao,
        )
        LaboratoryResultService._log(
            AuditAction.RESULTADO_CRIADO,
            user,
            request,
            resultado,
            f"Resultado criado para o pedido {pedido.numero_pedido}.",
        )
        LaboratoryCacheService.invalidate_all(patient_id=pedido.paciente_id, consulta_id=pedido.consulta_id)
        return resultado

    @staticmethod
    @transaction.atomic
    def editar_resultado(
        resultado_id: int,
        user,
        *,
        observacoes: str | None = None,
        conclusao: str | None = None,
        parametros: list[dict] | None = None,
        request=None,
    ):
        LaboratoryResultService._ensure_laboratorio(user)
        resultado = (
            ResultadoLaboratorial.objects.select_for_update(of=("self",))
            .select_related("pedido_laboratorial")
            .get(pk=resultado_id)
        )
        if not resultado.is_editavel:
            raise ValueError("Não é possível alterar um resultado já validado.")

        update_fields = ["updated_at"]
        if observacoes is not None:
            resultado.observacoes = observacoes
            update_fields.append("observacoes")
        if conclusao is not None:
            resultado.conclusao = conclusao
            update_fields.append("conclusao")
        resultado.save(update_fields=update_fields)

        # Lista completa de parâmetros (substitui a anterior): é assim que um valor errado se corrige.
        if parametros is not None:
            resultado.parametros.all().delete()
            for ordem, item in enumerate(parametros):
                if not (item.get("nome") and item.get("valor")):
                    continue
                ParametroResultado.objects.create(
                    resultado=resultado,
                    nome=item["nome"],
                    valor=item["valor"],
                    unidade=item.get("unidade", ""),
                    valor_minimo=item.get("valor_minimo", ""),
                    valor_maximo=item.get("valor_maximo", ""),
                    interpretacao=LaboratoryResultService._calcular_interpretacao(
                        item["valor"], item.get("valor_minimo", ""), item.get("valor_maximo", "")
                    ),
                    ordem=item.get("ordem") or ordem,
                )

        LaboratoryResultService._log(
            AuditAction.RESULTADO_EDITADO,
            user,
            request,
            resultado,
            f"Resultado editado — pedido {resultado.pedido_laboratorial.numero_pedido}.",
        )
        pedido = resultado.pedido_laboratorial
        LaboratoryCacheService.invalidate_all(patient_id=pedido.paciente_id, consulta_id=pedido.consulta_id)
        return resultado

    @staticmethod
    @transaction.atomic
    def adicionar_parametro(resultado_id: int, user, data: dict, request=None):
        LaboratoryResultService._ensure_laboratorio(user)
        resultado = (
            ResultadoLaboratorial.objects.select_for_update(of=("self",))
            .select_related("pedido_laboratorial")
            .get(pk=resultado_id)
        )
        if not resultado.is_editavel:
            raise ValueError("Não é possível alterar parâmetros de um resultado validado.")

        interpretacao = data.get("interpretacao") or LaboratoryResultService._calcular_interpretacao(
            data.get("valor", ""),
            data.get("valor_minimo", ""),
            data.get("valor_maximo", ""),
        )
        parametro = ParametroResultado.objects.create(
            resultado=resultado,
            nome=data["nome"],
            valor=data["valor"],
            unidade=data.get("unidade", ""),
            valor_minimo=data.get("valor_minimo", ""),
            valor_maximo=data.get("valor_maximo", ""),
            interpretacao=interpretacao,
            ordem=data.get("ordem", 0),
        )
        resultado.estado = ResultadoLaboratorialEstado.RESULTADO_PENDENTE
        resultado.save(update_fields=["estado", "updated_at"])
        return parametro

    @staticmethod
    @transaction.atomic
    def validar_resultado(resultado_id: int, user, request=None):
        if not user.is_superuser and user.role not in {UserRole.ADMINISTRADOR, UserRole.LABORATORIO}:
            raise ValueError("Sem permissão para validar resultados.")

        resultado = (
            ResultadoLaboratorial.objects.select_for_update(of=("self",))
            .select_related(
                "pedido_laboratorial",
                "pedido_laboratorial__consulta",
                "pedido_laboratorial__paciente",
            )
            .get(pk=resultado_id)
        )
        if resultado.estado not in {
            ResultadoLaboratorialEstado.RESULTADO_PENDENTE,
            ResultadoLaboratorialEstado.EM_PROCESSAMENTO,
        }:
            raise ValueError("Apenas resultados pendentes podem ser validados.")

        now = timezone.now()
        era_correccao = resultado.em_correccao
        resultado.estado = ResultadoLaboratorialEstado.VALIDADO
        resultado.data_validacao = now
        resultado.validado_por = user
        resultado.em_correccao = False
        resultado.save(
            update_fields=["estado", "data_validacao", "validado_por", "em_correccao", "updated_at"]
        )
        if era_correccao:
            resultado.correccoes.filter(concluida_em__isnull=True).update(
                concluida_em=now, concluida_por=user, updated_at=now
            )

        pedido = resultado.pedido_laboratorial
        if pedido.estado != PedidoLaboratorialEstado.CONCLUIDO:
            pedido.estado = PedidoLaboratorialEstado.CONCLUIDO
            pedido.data_conclusao = now
            pedido.save(update_fields=["estado", "data_conclusao", "updated_at"])
            pedido.exames.update(estado=PedidoLaboratorialEstado.CONCLUIDO, updated_at=now)
            if pedido.pedido_consulta_id:
                from apps.appointments.constants import PedidoEstado as ConsultaPedidoEstado

                pedido.pedido_consulta.estado = ConsultaPedidoEstado.CONCLUIDO
                pedido.pedido_consulta.save(update_fields=["estado", "updated_at"])

        consulta = pedido.consulta
        # Exame directo não tem consulta: o resultado fica no histórico do utente.
        if consulta is not None and resultado.conclusao:
            etiqueta = " corrigido" if era_correccao else ""
            nota = f"\n[Lab {pedido.numero_pedido}{etiqueta}] {resultado.conclusao}"
            consulta.clinical_notes = f"{consulta.clinical_notes}{nota}".strip()
            consulta.save(update_fields=["clinical_notes", "updated_at"])

        PatientHistoryService.record(
            patient=pedido.paciente,
            event_type=HistoryEventType.EXAME,
            title=(
                f"Resultado laboratorial corrigido — {pedido.numero_pedido}"
                if era_correccao
                else f"Resultado laboratorial — {pedido.numero_pedido}"
            ),
            description=resultado.conclusao or "Resultado laboratorial validado.",
            user=user,
            source_module="laboratory",
            source_id=resultado.pk,
            metadata={"pedido_id": pedido.pk, "resultado_id": resultado.pk},
        )

        LaboratoryResultService._log(
            AuditAction.RESULTADO_VALIDADO,
            user,
            request,
            resultado,
            f"Resultado validado — pedido {pedido.numero_pedido}.",
        )

        event_bus.publish(
            EventNames.LABORATORY_RESULT_VALIDATED,
            {
                "resultado_id": resultado.pk,
                "pedido_id": pedido.pk,
                "consulta_id": pedido.consulta_id,
                "patient_id": pedido.paciente_id,
            },
        )

        from apps.laboratory.services.result_notification import (
            notify_ordering_doctor_result_validated,
        )
        from apps.laboratory.tasks import actualizar_dashboard, actualizar_prontuario

        # Sync: o médico precisa do alerta mesmo sem worker Celery (piloto).
        notify_ordering_doctor_result_validated(
            resultado.pk, kind="corrigido" if era_correccao else "validado"
        )
        actualizar_dashboard.delay()
        actualizar_prontuario.delay(resultado.pk)

        LaboratoryCacheService.invalidate_all(patient_id=pedido.paciente_id, consulta_id=pedido.consulta_id)
        return resultado

    @staticmethod
    def _snapshot_valores(resultado) -> dict:
        return {
            "conclusao": resultado.conclusao,
            "observacoes": resultado.observacoes,
            "parametros": [
                {
                    "nome": p.nome,
                    "valor": p.valor,
                    "unidade": p.unidade,
                    "valor_minimo": p.valor_minimo,
                    "valor_maximo": p.valor_maximo,
                    "interpretacao": p.interpretacao,
                }
                for p in resultado.parametros.all()
            ],
            "data_validacao": resultado.data_validacao.isoformat() if resultado.data_validacao else None,
            "validado_por": resultado.validado_por.get_full_name() if resultado.validado_por else None,
        }

    @staticmethod
    def valores_para_clinica(resultado) -> dict:
        """Valores que a equipa clínica (médico, director, enfermagem) pode ver.

        - validado/entregue: valores actuais (parametros=None → usar os actuais);
        - em correcção: valores anteriores (os últimos validados) + aviso;
        - ainda não validado: sem valores.
        """
        if resultado.em_correccao:
            aberta = next((c for c in resultado.correccoes.all() if c.concluida_em is None), None)
            anteriores = aberta.valores_anteriores if aberta else {}
            return {
                "disponivel": True,
                "em_correccao": True,
                "correccao_motivo": aberta.motivo if aberta else "",
                "conclusao": anteriores.get("conclusao", ""),
                "observacoes": anteriores.get("observacoes", ""),
                "parametros": anteriores.get("parametros", []),
            }
        if resultado.estado in {
            ResultadoLaboratorialEstado.VALIDADO,
            ResultadoLaboratorialEstado.ENTREGUE,
        }:
            return {
                "disponivel": True,
                "em_correccao": False,
                "correccao_motivo": "",
                "conclusao": resultado.conclusao,
                "observacoes": resultado.observacoes,
                "parametros": None,
            }
        return {
            "disponivel": False,
            "em_correccao": False,
            "correccao_motivo": "",
            "conclusao": "",
            "observacoes": "",
            "parametros": [],
        }

    @staticmethod
    @transaction.atomic
    def corrigir_resultado(resultado_id: int, user, motivo: str, request=None):
        """Reabre um resultado validado para correcção, guardando os valores anteriores."""
        LaboratoryResultService._ensure_laboratorio(user)
        motivo = (motivo or "").strip()
        if not motivo:
            raise ValueError("Indique o motivo da correcção.")
        resultado = (
            ResultadoLaboratorial.objects.select_for_update(of=("self",))
            .select_related("pedido_laboratorial", "validado_por")
            .get(pk=resultado_id)
        )
        if resultado.em_correccao:
            raise ValueError("Este resultado já está em correcção.")
        if resultado.estado not in {
            ResultadoLaboratorialEstado.VALIDADO,
            ResultadoLaboratorialEstado.ENTREGUE,
        }:
            raise ValueError("Só resultados validados podem ser corrigidos. Edite-o directamente.")

        ResultadoCorreccao.objects.create(
            resultado=resultado,
            motivo=motivo,
            valores_anteriores=LaboratoryResultService._snapshot_valores(resultado),
            aberta_por=user,
        )
        resultado.em_correccao = True
        resultado.estado = ResultadoLaboratorialEstado.RESULTADO_PENDENTE
        resultado.save(update_fields=["em_correccao", "estado", "updated_at"])

        pedido = resultado.pedido_laboratorial
        LaboratoryResultService._log(
            AuditAction.RESULTADO_CORRECCAO,
            user,
            request,
            resultado,
            f"Correcção aberta — pedido {pedido.numero_pedido}: {motivo}",
            metadata={"pedido_id": pedido.pk, "motivo": motivo},
        )

        from apps.laboratory.services.result_notification import (
            notify_ordering_doctor_result_validated,
        )

        notify_ordering_doctor_result_validated(resultado.pk, kind="em_correccao", motivo=motivo)
        LaboratoryCacheService.invalidate_all(patient_id=pedido.paciente_id, consulta_id=pedido.consulta_id)
        return resultado

    @staticmethod
    @transaction.atomic
    def publicar_resultado(resultado_id: int, user, request=None):
        LaboratoryResultService._ensure_laboratorio(user)
        resultado = (
            ResultadoLaboratorial.objects.select_for_update(of=("self",))
            .select_related("pedido_laboratorial")
            .get(pk=resultado_id)
        )
        if resultado.estado != ResultadoLaboratorialEstado.VALIDADO:
            raise ValueError("Apenas resultados validados podem ser publicados.")

        resultado.estado = ResultadoLaboratorialEstado.ENTREGUE
        resultado.data_publicacao = timezone.now()
        resultado.save(update_fields=["estado", "data_publicacao", "updated_at"])

        LaboratoryResultService._log(
            AuditAction.RESULTADO_PUBLICADO,
            user,
            request,
            resultado,
            f"Resultado publicado — pedido {resultado.pedido_laboratorial.numero_pedido}.",
        )

        event_bus.publish(
            EventNames.LABORATORY_RESULT_PUBLISHED,
            {
                "resultado_id": resultado.pk,
                "pedido_id": resultado.pedido_laboratorial_id,
            },
        )

        from apps.laboratory.tasks import publicar_resultado_async

        publicar_resultado_async.delay(resultado.pk)

        pedido = resultado.pedido_laboratorial
        LaboratoryCacheService.invalidate_all(patient_id=pedido.paciente_id, consulta_id=pedido.consulta_id)
        return resultado

    @staticmethod
    @transaction.atomic
    def anexar_documento(resultado_id: int, user, upload, *, descricao: str = "", request=None):
        LaboratoryResultService._ensure_laboratorio(user)
        from apps.files.models import StoredFile

        resultado = (
            ResultadoLaboratorial.objects.select_for_update(of=("self",))
            .select_related("pedido_laboratorial")
            .get(pk=resultado_id)
        )
        if not resultado.is_editavel:
            raise ValueError("Não é possível anexar ficheiros a um resultado validado.")

        mime = getattr(upload, "content_type", "")
        tipo = ALLOWED_ATTACHMENT_MIMES.get(mime)
        if not tipo:
            raise ValueError("Tipo de ficheiro não permitido. Use PDF, PNG, JPEG ou DOCX.")

        stored = StoredFile.objects.create(
            name=upload.name,
            file=upload,
            mime_type=mime,
            size=upload.size,
            uploaded_by=user,
        )
        anexo = AnexoResultado.objects.create(
            resultado=resultado,
            ficheiro=stored,
            tipo=tipo,
            descricao=descricao,
        )

        LaboratoryResultService._log(
            AuditAction.ANEXO_RESULTADO,
            user,
            request,
            resultado,
            f"Anexo {tipo} adicionado ao resultado.",
            metadata={"anexo_id": anexo.pk},
        )
        event_bus.publish(EventNames.FILE_UPLOADED, {"stored_file_id": stored.pk, "module": "laboratory"})
        return anexo

    @staticmethod
    def registar_download(resultado_id: int, user, request=None):
        resultado = ResultadoLaboratorial.objects.select_related("pedido_laboratorial").get(pk=resultado_id)
        LaboratoryResultService._log(
            AuditAction.RESULTADO_DOWNLOAD,
            user,
            request,
            resultado,
            f"Download do resultado — pedido {resultado.pedido_laboratorial.numero_pedido}.",
        )

    @staticmethod
    def get_dashboard_resultados() -> dict:
        from django.contrib.auth import get_user_model
        from django.db.models import Count
        from django.db.models.functions import TruncDate

        User = get_user_model()
        today = timezone.localdate()

        pendentes = ResultadoLaboratorial.objects.filter(
            estado__in=[
                ResultadoLaboratorialEstado.EM_PROCESSAMENTO,
                ResultadoLaboratorialEstado.RESULTADO_PENDENTE,
            ]
        ).count()
        validados = ResultadoLaboratorial.objects.filter(estado=ResultadoLaboratorialEstado.VALIDADO).count()
        entregues_hoje = ResultadoLaboratorial.objects.filter(
            estado=ResultadoLaboratorialEstado.ENTREGUE,
            data_publicacao__date=today,
        ).count()

        concluidos = ResultadoLaboratorial.objects.filter(
            data_validacao__isnull=False,
            data_resultado__isnull=False,
        ).order_by("-data_validacao")[:50]
        tempos = []
        for r in concluidos:
            delta = r.data_validacao - r.data_resultado
            tempos.append(delta.total_seconds() / 60)
        tempo_medio = round(sum(tempos) / len(tempos), 1) if tempos else 0

        por_tecnico = list(
            ResultadoLaboratorial.objects.filter(responsavel__isnull=False)
            .values("responsavel__first_name", "responsavel__last_name")
            .annotate(total=Count("id"))
            .order_by("-total")[:10]
        )

        por_dia = list(
            ResultadoLaboratorial.objects.filter(data_resultado__isnull=False)
            .annotate(dia=TruncDate("data_resultado"))
            .values("dia")
            .annotate(total=Count("id"))
            .order_by("-dia")[:7]
        )

        return {
            "resultados_pendentes": pendentes,
            "resultados_validados": validados,
            "resultados_entregues_hoje": entregues_hoje,
            "tempo_medio_validacao_minutos": tempo_medio,
            "exames_por_tecnico": [
                {
                    "tecnico": f"{r['responsavel__first_name']} {r['responsavel__last_name']}".strip(),
                    "total": r["total"],
                }
                for r in por_tecnico
            ],
            "exames_por_dia": [
                {"data": r["dia"].isoformat() if r["dia"] else None, "total": r["total"]} for r in por_dia
            ],
        }
