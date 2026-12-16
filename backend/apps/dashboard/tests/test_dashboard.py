"""Testes do dashboard clínico e administrativo."""

import pytest
from django.contrib.auth import get_user_model
from rest_framework import status

from apps.authentication.models import UserRole
from apps.patients.services.patient_service import PatientService

User = get_user_model()


@pytest.fixture
def doctor_user(db):
    return User.objects.create_user(
        email="medico@test.gw",
        password="Medico@123",
        first_name="Paulo",
        last_name="Médico",
        role=UserRole.MEDICO,
    )


@pytest.fixture
def patient(db, receptionist_user):
    return PatientService.create(
        {
            "first_name": "Ana",
            "last_name": "Costa",
            "birth_date": __import__("datetime").date(1990, 3, 15),
            "gender": "F",
            "phone": "+245955111222",
            "document_number": "DOC-DASH",
            "document_type": "BI",
        },
        user=receptionist_user,
        emergency_contacts=[
            {
                "name": "Contacto",
                "phone": "+245955333444",
                "relationship": "CONJUGE",
                "is_primary": True,
            }
        ],
    )


@pytest.mark.django_db
class TestDashboardIntegration:
    def test_clinical_summary_requires_patients_view(self, api_client, doctor_user):
        api_client.force_authenticate(user=doctor_user)
        response = api_client.get("/api/v1/dashboard/clinical/")
        assert response.status_code == status.HTTP_200_OK
        assert "total_patients" in response.data["data"]["cards"]

    def test_admin_summary_includes_patient_cards(self, api_client, admin_user, patient):
        api_client.force_authenticate(user=admin_user)
        response = api_client.get("/api/v1/dashboard/admin/")
        assert response.status_code == status.HTTP_200_OK
        cards = response.data["data"]["cards"]
        assert cards["total_patients"] >= 1
        assert "recent_patient_activity" in response.data["data"]


@pytest.mark.django_db
def test_rececao_ve_retornos_ainda_por_marcar():
    from datetime import date, timedelta

    from django.contrib.auth import get_user_model
    from django.utils import timezone

    from apps.appointments.constants import AppointmentStatus
    from apps.appointments.models import Appointment, Seguimento
    from apps.dashboard.services import DashboardService
    from apps.patients.models import Patient

    medico = get_user_model().objects.create_user(
        email="med.retorno@example.test", password="x", first_name="Ana", last_name="Teste", role="MEDICO"
    )
    paciente = Patient.objects.create(
        first_name="Re", last_name="Torno", birth_date=date(1990, 1, 1), gender="F", patient_number="PAC-RET-1"
    )
    agora = timezone.now()

    def consulta(numero, quando, **extra):
        return Appointment.objects.create(
            patient=paciente, doctor=medico, appointment_number=numero, scheduled_at=quando,
            consultation_date=timezone.localdate(quando), created_by=medico, **extra,
        )

    feita = consulta("RET-1", agora - timedelta(hours=1), status=AppointmentStatus.CONCLUIDA)
    seguimento = Seguimento.objects.create(
        consulta=feita, data_retorno=timezone.localdate() + timedelta(days=5), motivo="Motivo clínico"
    )

    retornos = DashboardService.get_reception_summary()["retornos"]
    assert [r["patient_name"] for r in retornos] == [paciente.full_name]
    assert "Motivo clínico" not in str(retornos)

    marcada = consulta("RET-2", agora + timedelta(days=5))
    assert DashboardService.get_reception_summary()["retornos"] == []
    Appointment.objects.filter(pk=marcada.pk).update(status=AppointmentStatus.CANCELADA)
    assert len(DashboardService.get_reception_summary()["retornos"]) == 1

    Seguimento.objects.filter(pk=seguimento.pk).update(data_retorno=timezone.localdate() + timedelta(days=20))
    assert DashboardService.get_reception_summary()["retornos"] == []
