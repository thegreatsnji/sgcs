"""Utentes que a Receção enviou à enfermagem e que esperam pela triagem."""

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.audit_logs.models import AuditAction
from apps.audit_logs.services import AuditService
from apps.patients.models import Patient
from apps.patients.services.patient_service import PatientService
from apps.reception.constants import TRIAGE_WAITING_MAX_HOURS, EsperaTriagemEstado
from apps.reception.models import EsperaTriagem, ReceptionCheckIn


class TriageWaitingService:
    @staticmethod
    def listar():
        """Urgentes primeiro, depois por ordem de chegada. Pedidos antigos deixam de aparecer."""
        limite = timezone.now() - timedelta(hours=TRIAGE_WAITING_MAX_HOURS)
        return (
            EsperaTriagem.objects.filter(
                estado=EsperaTriagemEstado.ESPERA, enviado_em__gte=limite, patient__is_deleted=False
            )
            .select_related("patient")
            .order_by("-urgente", "enviado_em", "pk")
        )

    @staticmethod
    @transaction.atomic
    def enviar(patient_id: int, user, *, urgente: bool = False, request=None) -> EsperaTriagem:
        from apps.reception.services.reception_service import ReceptionService

        # Bloqueia a ficha: dois cliques ou dois balcões não criam duas esperas.
        patient = Patient.objects.select_for_update().get(
            pk=PatientService.get_active_queryset().get(pk=patient_id).pk
        )
        if ReceptionService._patient_has_active_queue(patient):
            raise ValueError("Este utente já fez a triagem e está na fila de atendimento.")

        actual = TriageWaitingService.listar().filter(patient=patient).first()
        if actual:
            if urgente and not actual.urgente:
                actual.urgente = True
                actual.save(update_fields=["urgente", "updated_at"])
                TriageWaitingService._log(actual, user, "marcado como urgente na espera de triagem", request)
            return actual

        # Uma espera esquecida de outro dia não impede a visita de hoje.
        EsperaTriagem.objects.filter(patient=patient, estado=EsperaTriagemEstado.ESPERA).update(
            estado=EsperaTriagemEstado.RETIRADA, updated_at=timezone.now()
        )
        espera = EsperaTriagem.objects.create(patient=patient, enviado_por=user, urgente=urgente)
        TriageWaitingService._log(espera, user, "enviado para a triagem de enfermagem", request)
        return espera

    @staticmethod
    @transaction.atomic
    def retirar(espera_id: int, user, request=None) -> EsperaTriagem:
        espera = EsperaTriagem.objects.select_for_update(of=("self",)).select_related("patient").get(pk=espera_id)
        if espera.estado == EsperaTriagemEstado.ESPERA:
            espera.estado = EsperaTriagemEstado.RETIRADA
            espera.save(update_fields=["estado", "updated_at"])
            TriageWaitingService._log(espera, user, "retirado da espera de triagem", request)
        return espera

    @staticmethod
    def concluir(check_in: ReceptionCheckIn) -> None:
        """A triagem foi feita (por quem quer que seja): o utente sai da lista."""
        EsperaTriagem.objects.filter(
            patient_id=check_in.patient_id, estado=EsperaTriagemEstado.ESPERA
        ).update(estado=EsperaTriagemEstado.FEITA, check_in=check_in, updated_at=timezone.now())

    @staticmethod
    def _log(espera: EsperaTriagem, user, texto: str, request) -> None:
        AuditService.log(
            action=AuditAction.RECEPTION_STATUS_CHANGE,
            user=user,
            request=request,
            description=f"Utente {espera.patient.full_name} {texto}.",
            resource_type="espera_triagem",
            resource_id=str(espera.pk),
            metadata={"patient_id": espera.patient_id, "urgente": espera.urgente},
        )
