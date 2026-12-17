"""Views do módulo de receção."""

from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.views import APIView

from apps.reception.filters import ReceptionHistoryFilter, WaitingQueueFilter
from apps.patients.models import Patient
from apps.reception.models import EsperaTriagem, ReceptionCheckIn, Referral, WaitingQueue
from apps.reception.permissions import ReceptionPermissionMixin
from apps.reception.serializers import (
    AssignToDoctorSerializer,
    CheckInCreateSerializer,
    EsperaTriagemSerializer,
    ReceptionCheckInSerializer,
    ReferralCreateSerializer,
    ReferralSerializer,
    SendToTriageSerializer,
    WaitingQueueSerializer,
    WaitingQueueUpdateSerializer,
)
from apps.reception.services.reception_service import ReceptionService
from apps.reception.services.triage_waiting_service import TriageWaitingService
from core.pagination import StandardPagination
from core.responses import error_response, success_response


@extend_schema_view(
    check_in=extend_schema(tags=["Receção"]),
    queue=extend_schema(tags=["Receção"]),
    update_queue=extend_schema(tags=["Receção"]),
    assign_to_doctor=extend_schema(tags=["Receção"]),
    history=extend_schema(tags=["Receção"]),
    create_referral=extend_schema(tags=["Receção"]),
    pending_clinical_lab_orders=extend_schema(tags=["Receção"]),
    mark_lab_order_billed=extend_schema(tags=["Receção"]),
)
class ReceptionViewSet(ReceptionPermissionMixin, viewsets.GenericViewSet):
    pagination_class = StandardPagination
    filterset_class = WaitingQueueFilter

    @extend_schema(request=CheckInCreateSerializer, tags=["Receção"])
    @action(detail=False, methods=["post"], url_path="check-in")
    def check_in(self, request):
        serializer = CheckInCreateSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        check_in = serializer.save()
        data = ReceptionCheckInSerializer(check_in).data
        queue_entry = WaitingQueueSerializer(check_in.queue_entry).data
        return success_response(
            data={"check_in": data, "queue_entry": queue_entry},
            message="Check-in efectuado com sucesso.",
            status=status.HTTP_201_CREATED,
        )

    @action(detail=False, methods=["get"], url_path="triage-waiting")
    def triage_waiting(self, request):
        """Quem espera pela triagem."""
        return success_response(
            data=EsperaTriagemSerializer(TriageWaitingService.listar(), many=True).data,
            message="Utentes à espera de triagem obtidos com sucesso.",
        )

    @triage_waiting.mapping.post
    def send_to_triage(self, request):
        serializer = SendToTriageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            espera = TriageWaitingService.enviar(
                serializer.validated_data["patient_id"],
                request.user,
                urgente=serializer.validated_data["urgente"],
                request=request,
            )
        except Patient.DoesNotExist:
            return error_response("Paciente não encontrado.", status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)
        return success_response(
            data=EsperaTriagemSerializer(espera).data,
            message="Utente enviado para a triagem.",
            status=status.HTTP_201_CREATED,
        )

    @action(detail=False, methods=["post"], url_path=r"triage-waiting/(?P<espera_id>\d+)/remove")
    def remove_triage_waiting(self, request, espera_id=None):
        try:
            espera = TriageWaitingService.retirar(int(espera_id), request.user, request=request)
        except EsperaTriagem.DoesNotExist:
            return error_response("Registo não encontrado.", status=status.HTTP_404_NOT_FOUND)
        return success_response(
            data=EsperaTriagemSerializer(espera).data, message="Utente retirado da lista."
        )

    @action(detail=False, methods=["get"], url_path="queue")
    def queue(self, request):
        filtering = any(
            request.query_params.get(key)
            for key in ("status", "priority", "patient", "doctor", "unassigned")
        )
        queryset = ReceptionService.get_active_queue(use_cache=not filtering)
        if hasattr(queryset, "filter"):
            filterset = WaitingQueueFilter(request.query_params, queryset=queryset)
            queryset = filterset.qs
        page = self.paginate_queryset(queryset)
        serializer = WaitingQueueSerializer(page, many=True, context={"request": request})
        paginated = self.get_paginated_response(serializer.data)
        return success_response(
            data={
                "count": paginated.data["count"],
                "next": paginated.data["next"],
                "previous": paginated.data["previous"],
                "results": paginated.data["results"],
            },
            message="Fila de espera obtida com sucesso.",
        )

    @extend_schema(request=WaitingQueueUpdateSerializer, tags=["Receção"])
    @action(detail=False, methods=["patch"], url_path=r"queue/(?P<queue_id>\d+)")
    def update_queue(self, request, queue_id=None):
        try:
            entry = WaitingQueue.objects.get(pk=queue_id)
        except WaitingQueue.DoesNotExist:
            return error_response("Registo não encontrado.", status=status.HTTP_404_NOT_FOUND)
        serializer = WaitingQueueUpdateSerializer(
            entry,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        return success_response(
            data=WaitingQueueSerializer(updated).data,
            message="Fila actualizada com sucesso.",
        )

    @extend_schema(request=AssignToDoctorSerializer, tags=["Receção"])
    @action(detail=False, methods=["post"], url_path="assign-to-doctor")
    def assign_to_doctor(self, request):
        serializer = AssignToDoctorSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        referral = serializer.save()
        queue_entry = WaitingQueue.objects.filter(check_in=referral.check_in).first()
        from apps.appointments.models import Appointment

        consulta = (
            Appointment.objects.filter(referral_id=referral.pk).order_by("-pk").first()
        )
        if not consulta and referral.check_in_id:
            consulta = (
                Appointment.objects.filter(check_in_id=referral.check_in_id)
                .order_by("-pk")
                .first()
            )
        consulta_payload = None
        if consulta:
            consulta_payload = {
                "id": consulta.pk,
                "appointment_number": consulta.appointment_number,
                "status": consulta.status,
                "doctor_id": consulta.doctor_id,
                "doctor_name": consulta.doctor.get_full_name() if consulta.doctor_id else None,
            }
        return success_response(
            data={
                "referral": ReferralSerializer(referral).data,
                "queue_entry": WaitingQueueSerializer(queue_entry).data if queue_entry else None,
                "consulta": consulta_payload,
            },
            message="Paciente encaminhado para médico com sucesso.",
            status=status.HTTP_201_CREATED,
        )

    @action(detail=False, methods=["get"], url_path="doctor-assignment-options")
    def doctor_assignment_options(self, request):
        patient_id = request.query_params.get("patient_id")
        check_in_id = request.query_params.get("check_in_id")
        queue_id = request.query_params.get("queue_id")
        try:
            patient_id_int = int(patient_id) if patient_id else None
            check_in_id_int = int(check_in_id) if check_in_id else None
            queue_id_int = int(queue_id) if queue_id else None
        except (TypeError, ValueError):
            return error_response("Parâmetros inválidos.", status=status.HTTP_400_BAD_REQUEST)
        data = ReceptionService.get_doctor_assignment_options(
            patient_id_int or 0,
            check_in_id=check_in_id_int,
            queue_id=queue_id_int,
        )
        return success_response(data=data, message="Opções de médico obtidas com sucesso.")

    @action(detail=False, methods=["get"], url_path="pending-clinical-lab-orders")
    def pending_clinical_lab_orders(self, request):
        from apps.appointments.models import PedidoImagiologia, PedidoLaboratorio

        estado = request.query_params.get("estado_faturacao", "").strip()
        data = self._consultation_exam_orders(PedidoLaboratorio, estado, "CONSULTA")
        data.extend(self._consultation_exam_orders(PedidoImagiologia, estado, "IMAGIOLOGIA"))
        data.extend(self._walk_in_lab_orders(estado))
        data.sort(key=lambda row: row["created_at"])
        return success_response(data=data, message="Exames pedidos obtidos com sucesso.")

    @staticmethod
    def _consultation_exam_orders(model, estado: str, origem: str) -> list[dict]:
        """Pedidos feitos pelo médico na consulta (laboratório ou imagiologia)."""
        from apps.appointments.constants import PedidoLaboratorioEstadoFaturacao

        qs = model.objects.select_related("consulta__patient", "servico").order_by("created_at")
        if estado in {"", "AGUARDA_REGULARIZACAO"}:
            qs = qs.filter(
                estado_faturacao=PedidoLaboratorioEstadoFaturacao.AGUARDA_REGULARIZACAO
            )
        elif estado == "TODOS":
            qs = qs.filter(
                estado_faturacao__in=[
                    PedidoLaboratorioEstadoFaturacao.AGUARDA_REGULARIZACAO,
                    PedidoLaboratorioEstadoFaturacao.REGULARIZADO,
                ]
            )
        else:
            qs = qs.filter(estado_faturacao=estado)
        return [
            {
                "id": pedido.pk,
                "paciente_id": pedido.consulta.patient_id,
                "paciente_nome": pedido.consulta.patient.full_name,
                "paciente_codigo": pedido.consulta.patient.patient_number,
                "tipo_exame": pedido.tipo_exame,
                "estado_faturacao": pedido.estado_faturacao,
                "estado_faturacao_label": pedido.get_estado_faturacao_display(),
                "prioridade": pedido.prioridade,
                "created_at": pedido.created_at.isoformat(),
                "servico": (
                    {
                        "id": pedido.servico_id,
                        "codigo": pedido.servico.codigo,
                        "nome": pedido.servico.nome,
                    }
                    if pedido.servico_id
                    else None
                ),
                "origem": origem,
            }
            for pedido in qs
        ]

    @staticmethod
    def _walk_in_lab_orders(estado: str) -> list[dict]:
        """Exames directos (sem consulta) na mesma lista «Exames a regularizar»."""
        from apps.appointments.constants import PedidoLaboratorioEstadoFaturacao
        from apps.laboratory.billing import ESTADO_FATURACAO_LABELS
        from apps.laboratory.constants import PedidoLaboratorialEstado
        from apps.laboratory.models import PedidoLaboratorial

        qs = (
            PedidoLaboratorial.objects.filter(consulta__isnull=True)
            .exclude(estado=PedidoLaboratorialEstado.CANCELADO)
            .select_related("paciente", "servico")
            .prefetch_related("exames")
        )
        if estado in {"", "AGUARDA_REGULARIZACAO"}:
            qs = qs.filter(estado_faturacao=PedidoLaboratorioEstadoFaturacao.AGUARDA_REGULARIZACAO)
        elif estado == "TODOS":
            qs = qs.filter(
                estado_faturacao__in=[
                    PedidoLaboratorioEstadoFaturacao.AGUARDA_REGULARIZACAO,
                    PedidoLaboratorioEstadoFaturacao.REGULARIZADO,
                ]
            )
        else:
            qs = qs.filter(estado_faturacao=estado)
        rows = []
        for pedido in qs:
            exame = pedido.exames.first()
            rows.append(
                {
                    "id": pedido.pk,
                    "paciente_id": pedido.paciente_id,
                    "paciente_nome": pedido.paciente.full_name,
                    "paciente_codigo": pedido.paciente.patient_number,
                    "tipo_exame": exame.nome_exame if exame else pedido.numero_pedido,
                    "estado_faturacao": pedido.estado_faturacao,
                    "estado_faturacao_label": ESTADO_FATURACAO_LABELS.get(
                        pedido.estado_faturacao, pedido.estado_faturacao
                    ),
                    "prioridade": pedido.prioridade,
                    "created_at": pedido.created_at.isoformat(),
                    "servico": (
                        {
                            "id": pedido.servico_id,
                            "codigo": pedido.servico.codigo,
                            "nome": pedido.servico.nome,
                        }
                        if pedido.servico_id
                        else None
                    ),
                    "origem": "DIRECTO",
                    "numero_pedido": pedido.numero_pedido,
                }
            )
        return rows

    @action(detail=False, methods=["post"], url_path="lab-walk-in")
    def lab_walk_in(self, request):
        """Exame directo: utente vem só ao laboratório (sem consulta)."""
        from apps.laboratory.serializers import PedidoLaboratorialSerializer
        from apps.laboratory.services.laboratory_service import LaboratoryService
        from apps.reception.serializers import LabWalkInSerializer

        serializer = LabWalkInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            pedidos = LaboratoryService.criar_exames_directos(
                data["patient_id"],
                data["servico_ids"],
                request.user,
                prioridade=data.get("prioridade") or "NORMAL",
                medico_externo=data.get("medico_externo", ""),
                observacoes=data.get("observacoes", ""),
                request=request,
            )
        except ValueError as exc:
            return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)
        return success_response(
            data=PedidoLaboratorialSerializer(pedidos, many=True).data,
            message="Exame(s) directo(s) registado(s). Cobre na Receção para o laboratório processar.",
            status=status.HTTP_201_CREATED,
        )

    @action(
        detail=False,
        methods=["post"],
        url_path=r"mark-lab-order-billed/(?P<order_id>\d+)",
    )
    def mark_lab_order_billed(self, request, order_id=None):
        from apps.appointments.constants import PedidoLaboratorioEstadoFaturacao
        from apps.appointments.models import PedidoImagiologia, PedidoLaboratorio

        # Corpo JSON «null» chega como None.
        body = request.data or {}
        origem = (request.query_params.get("origem") or body.get("origem") or "").upper()
        if origem == "DIRECTO":
            from apps.laboratory.models import PedidoLaboratorial
            from apps.laboratory.services.laboratory_service import LaboratoryService

            try:
                pedido_lab, already = LaboratoryService.marcar_directo_regularizado(int(order_id))
            except PedidoLaboratorial.DoesNotExist:
                return error_response("Exame directo não encontrado.", status=status.HTTP_404_NOT_FOUND)
            except ValueError as exc:
                return error_response(str(exc), status=status.HTTP_400_BAD_REQUEST)
            return success_response(
                data={
                    "id": pedido_lab.pk,
                    "estado_faturacao": pedido_lab.estado_faturacao,
                    "already_regularized": already,
                },
                message=(
                    "Exame directo já estava regularizado."
                    if already
                    else "Exame directo marcado como regularizado."
                ),
            )

        imagiologia = origem == "IMAGIOLOGIA"
        modelo = PedidoImagiologia if imagiologia else PedidoLaboratorio
        pedido = modelo.objects.filter(pk=int(order_id)).first()
        if pedido is None:
            return error_response(
                f"Pedido clínico de {'imagiologia' if imagiologia else 'laboratório'} não encontrado.",
                status=status.HTTP_404_NOT_FOUND,
            )
        if imagiologia and pedido.estado_faturacao == PedidoLaboratorioEstadoFaturacao.NAO_APLICAVEL:
            return error_response("Este pedido foi cancelado.", status=status.HTTP_400_BAD_REQUEST)
        already = pedido.estado_faturacao == PedidoLaboratorioEstadoFaturacao.REGULARIZADO
        if not already:
            pedido.estado_faturacao = PedidoLaboratorioEstadoFaturacao.REGULARIZADO
            pedido.save(update_fields=["estado_faturacao", "updated_at"])
        return success_response(
            data={
                "id": pedido.pk,
                "estado_faturacao": pedido.estado_faturacao,
                "already_regularized": already,
            },
            message=(
                "Pedido já estava regularizado."
                if already
                else "Pedido marcado como regularizado."
            ),
        )

    @action(detail=False, methods=["post"], url_path=r"imaging-orders/(?P<order_id>\d+)/cancel")
    def cancel_imaging_order(self, request, order_id=None):
        """Utente desistiu ou pedido por engano: sai da lista. Só antes de pago."""
        from django.db import transaction

        from apps.appointments.constants import PedidoEstado, PedidoLaboratorioEstadoFaturacao
        from apps.appointments.models import PedidoImagiologia
        from apps.audit_logs.models import AuditAction
        from apps.audit_logs.services import AuditService

        with transaction.atomic():
            pedido = (
                PedidoImagiologia.objects.select_for_update(of=("self",))
                .select_related("consulta")
                .filter(pk=int(order_id))
                .first()
            )
            if pedido is None:
                return error_response(
                    "Pedido de imagiologia não encontrado.", status=status.HTTP_404_NOT_FOUND
                )
            if pedido.estado_faturacao == PedidoLaboratorioEstadoFaturacao.REGULARIZADO:
                return error_response(
                    "Este exame já foi pago e não pode ser cancelado aqui.",
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if pedido.estado != PedidoEstado.CANCELADO:
                pedido.estado = PedidoEstado.CANCELADO
                pedido.estado_faturacao = PedidoLaboratorioEstadoFaturacao.NAO_APLICAVEL
                pedido.save(update_fields=["estado", "estado_faturacao", "updated_at"])
                AuditService.log(
                    action=AuditAction.RECEPTION_CANCEL,
                    user=request.user,
                    request=request,
                    description=f"Pedido de imagiologia cancelado: {pedido.tipo_exame}.",
                    resource_type="pedido_imagiologia",
                    resource_id=str(pedido.pk),
                    metadata={"patient_id": pedido.consulta.patient_id},
                )
        return success_response(data={"id": pedido.pk}, message="Pedido cancelado.")

    @action(detail=False, methods=["get"], url_path="history")
    def history(self, request):
        queryset = ReceptionCheckIn.objects.select_related("patient", "receptionist").order_by(
            "-check_in_time"
        )
        filterset = ReceptionHistoryFilter(request.query_params, queryset=queryset)
        queryset = filterset.qs
        page = self.paginate_queryset(queryset)
        serializer = ReceptionCheckInSerializer(page, many=True)
        paginated = self.get_paginated_response(serializer.data)
        return success_response(
            data={
                "count": paginated.data["count"],
                "next": paginated.data["next"],
                "previous": paginated.data["previous"],
                "results": paginated.data["results"],
            },
            message="Histórico obtido com sucesso.",
        )

    @extend_schema(request=ReferralCreateSerializer, tags=["Receção"])
    @action(detail=False, methods=["post"], url_path="referrals")
    def create_referral(self, request):
        serializer = ReferralCreateSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        referral = serializer.save()
        return success_response(
            data=ReferralSerializer(referral).data,
            message="Encaminhamento registado com sucesso.",
            status=status.HTTP_201_CREATED,
        )
