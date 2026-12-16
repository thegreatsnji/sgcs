"""Verificação de dependências cross-module."""


class PatientDependencyService:
    @staticmethod
    def has_active_appointments(patient_id: int) -> bool:
        from apps.appointments.services.appointment_service import AppointmentService

        return AppointmentService.has_active_appointments(patient_id)

    @staticmethod
    def has_pending_invoices(patient_id: int) -> bool:
        from apps.billing.constants import FaturaEstado
        from apps.billing.models import Fatura

        return Fatura.objects.filter(
            paciente_id=patient_id,
            estado__in={FaturaEstado.PENDENTE, FaturaEstado.PARCIAL},
        ).exists()

    @staticmethod
    def has_open_lab_orders(patient_id: int) -> bool:
        from apps.laboratory.constants import PedidoLaboratorialEstado
        from apps.laboratory.models import PedidoLaboratorial

        return (
            PedidoLaboratorial.objects.filter(paciente_id=patient_id)
            .exclude(estado__in={PedidoLaboratorialEstado.CONCLUIDO, PedidoLaboratorialEstado.CANCELADO})
            .exists()
        )

    @staticmethod
    def is_in_queue(patient_id: int) -> bool:
        from apps.reception.constants import QueueStatus
        from apps.reception.models import WaitingQueue

        return WaitingQueue.objects.filter(
            patient_id=patient_id,
            status__in={QueueStatus.WAITING, QueueStatus.CALLED, QueueStatus.IN_SERVICE},
        ).exists()

    @staticmethod
    def get_blocking_dependencies(patient_id: int) -> list[str]:
        dependencies = []
        if PatientDependencyService.has_active_appointments(patient_id):
            dependencies.append("consulta em aberto")
        if PatientDependencyService.has_pending_invoices(patient_id):
            dependencies.append("fatura por pagar")
        if PatientDependencyService.has_open_lab_orders(patient_id):
            dependencies.append("pedido de laboratório em aberto")
        if PatientDependencyService.is_in_queue(patient_id):
            dependencies.append("utente na fila de atendimento")
        return dependencies
