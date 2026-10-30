"""Sprint 23.5 — Atribuição explícita de médico pela Receção."""

from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status

from apps.appointments.constants import AppointmentStatus
from apps.appointments.models import Appointment
from apps.appointments.services.appointment_service import AppointmentService
from apps.audit_logs.models import AuditAction, AuditLog
from apps.authentication.models import UserRole
from apps.billing.constants import CATALOGO_VERSAO_ATIVA, FaturaEstado
from apps.billing.models import Servico
from apps.billing.services.billing_service import BillingService
from apps.patients.services.patient_service import PatientService
from apps.reception.constants import QueueStatus
from apps.reception.models import WaitingQueue
from apps.reception.services.reception_service import ReceptionService

User = get_user_model()


@pytest.fixture
def doctor_a(db):
    return User.objects.create_user(
        email="dr.a@test.gw",
        password="Medico@123",
        first_name="João",
        last_name="Silva",
        role=UserRole.MEDICO,
    )


@pytest.fixture
def doctor_b(db):
    return User.objects.create_user(
        email="dr.b@test.gw",
        password="Medico@123",
        first_name="Maria",
        last_name="Gomes",
        role=UserRole.MEDICO,
    )


@pytest.fixture
def nurse_user(db):
    return User.objects.create_user(
        email="enf.assign@test.gw",
        password="Enf@123",
        first_name="Ana",
        last_name="Enfermeira",
        role=UserRole.ENFERMEIRO,
    )


@pytest.fixture
def patient(db, receptionist_user):
    return PatientService.create(
        {
            "first_name": "Utente",
            "last_name": "Assign",
            "birth_date": date(1990, 1, 10),
            "gender": "F",
            "phone": "+245955700100",
            "document_number": "ASSIGN-001",
            "document_type": "BI",
        },
        user=receptionist_user,
        emergency_contacts=[
            {
                "name": "Contacto",
                "phone": "+245955700101",
                "relationship": "CONJUGE",
                "is_primary": True,
            }
        ],
    )


@pytest.fixture
def servico(db):
    return Servico.objects.create(
        codigo="ASSIGN-10K",
        nome="Consulta assign",
        categoria="CONSULTA",
        preco=Decimal("10000"),
        preco_confirmado=True,
        versao_catalogo=CATALOGO_VERSAO_ATIVA,
    )


def _queue_entry(receptionist_user, patient):
    check_in = ReceptionService.check_in(patient.pk, receptionist_user)
    return WaitingQueue.objects.get(check_in=check_in)


@pytest.mark.django_db
class TestDoctorAssignmentOptions:
    def test_lista_apenas_medicos_activos(
        self, api_client, receptionist_user, doctor_a, doctor_b, nurse_user, patient
    ):
        api_client.force_authenticate(user=receptionist_user)
        response = api_client.get(
            "/api/v1/reception/doctor-assignment-options/",
            {"patient_id": patient.pk},
        )
        assert response.status_code == 200
        ids = {row["id"] for row in response.data["data"]["doctors"]}
        assert doctor_a.pk in ids
        assert doctor_b.pk in ids
        assert nurse_user.pk not in ids
        assert receptionist_user.pk not in ids
        assert all("full_name" in row for row in response.data["data"]["doctors"])
        assert all("availability_label" in row for row in response.data["data"]["doctors"])


@pytest.mark.django_db
class TestExplicitAssign:
    def test_assign_requires_doctor_id(self, receptionist_user, patient, doctor_a):
        entry = _queue_entry(receptionist_user, patient)
        with pytest.raises(ValueError, match="Seleccione um médico"):
            ReceptionService.assign_to_doctor(queue_id=entry.pk, user=receptionist_user)

    def test_assign_to_doctor_a_and_doctor_queues(
        self, api_client, receptionist_user, doctor_a, doctor_b, patient
    ):
        entry = _queue_entry(receptionist_user, patient)
        ReceptionService.assign_to_doctor(
            queue_id=entry.pk, user=receptionist_user, doctor_id=doctor_a.pk
        )
        appointment = Appointment.objects.get(patient=patient)
        assert appointment.doctor_id == doctor_a.pk
        assert appointment.status == AppointmentStatus.EM_ESPERA
        entry.refresh_from_db()
        assert entry.status == QueueStatus.IN_SERVICE

        api_client.force_authenticate(user=doctor_a)
        qa = api_client.get("/api/v1/appointments/queue/")
        assert qa.status_code == 200
        ids_a = {row["id"] for row in qa.data["data"]["results"]}
        assert appointment.pk in ids_a

        api_client.force_authenticate(user=doctor_b)
        qb = api_client.get("/api/v1/appointments/queue/")
        ids_b = {row["id"] for row in qb.data["data"]["results"]}
        assert appointment.pk not in ids_b

    def test_unavailable_keeps_waiting_and_payment(
        self, receptionist_user, doctor_a, patient, servico
    ):
        entry = _queue_entry(receptionist_user, patient)
        fatura = BillingService.gerar_fatura(
            receptionist_user,
            paciente_id=patient.pk,
            itens=[{"servico_id": servico.pk, "quantidade": 1}],
        )
        p = BillingService.registar_pagamento(
            fatura.pk, receptionist_user, valor=Decimal("10000"), metodo_pagamento="DINHEIRO"
        )
        BillingService.confirmar_pagamento(p.pk, receptionist_user)

        other = PatientService.create(
            {
                "first_name": "Outro",
                "last_name": "Paciente",
                "birth_date": date(1985, 2, 2),
                "gender": "M",
                "phone": "+245955700200",
                "document_number": "ASSIGN-002",
                "document_type": "BI",
            },
            user=receptionist_user,
            emergency_contacts=[
                {
                    "name": "C",
                    "phone": "+245955700201",
                    "relationship": "CONJUGE",
                    "is_primary": True,
                }
            ],
        )
        busy = AppointmentService.criar_consulta(
            patient_id=other.pk,
            user=receptionist_user,
            doctor_id=doctor_a.pk,
        )
        busy.status = AppointmentStatus.EM_CONSULTA
        busy.consultation_date = timezone.localdate()
        busy.save(update_fields=["status", "consultation_date"])

        with pytest.raises(ValueError, match="não está disponível"):
            ReceptionService.assign_to_doctor(
                queue_id=entry.pk, user=receptionist_user, doctor_id=doctor_a.pk
            )

        entry.refresh_from_db()
        fatura.refresh_from_db()
        assert entry.status == QueueStatus.WAITING
        assert fatura.estado == FaturaEstado.PAGA
        assert Appointment.objects.filter(patient=patient).count() == 0

    def test_no_duplicates_on_assign(self, receptionist_user, doctor_a, patient):
        entry = _queue_entry(receptionist_user, patient)
        ReceptionService.assign_to_doctor(
            queue_id=entry.pk, user=receptionist_user, doctor_id=doctor_a.pk
        )
        assert WaitingQueue.objects.filter(patient=patient).count() == 1
        assert Appointment.objects.filter(patient=patient).count() == 1


def _triage_payload(patient, **extra):
    return {
        "patient_id": patient.pk,
        "triage_color": "GREEN",
        "age_at_check_in": 36,
        "weight": "70.0",
        "temperature": "36.8",
        "blood_pressure": "120/80",
        "symptoms": "Cefaleia",
        **extra,
    }


@pytest.mark.django_db
class TestDoctorChosenAtTriage:
    def test_check_in_with_doctor_sends_to_doctor_queue(
        self, api_client, receptionist_user, doctor_a, doctor_b, patient
    ):
        api_client.force_authenticate(user=receptionist_user)
        response = api_client.post(
            "/api/v1/reception/check-in/",
            _triage_payload(patient, doctor_id=doctor_a.pk),
            format="json",
        )
        assert response.status_code == 201, response.data
        queue_entry = response.data["data"]["queue_entry"]
        assert queue_entry["status"] == QueueStatus.IN_SERVICE
        assert queue_entry["assigned_doctor"]["id"] == doctor_a.pk

        appointment = Appointment.objects.get(patient=patient)
        assert appointment.doctor_id == doctor_a.pk
        assert appointment.status == AppointmentStatus.EM_ESPERA

        api_client.force_authenticate(user=doctor_a)
        ids_a = {
            row["id"]
            for row in api_client.get("/api/v1/appointments/queue/").data["data"]["results"]
        }
        assert appointment.pk in ids_a
        api_client.force_authenticate(user=doctor_b)
        ids_b = {
            row["id"]
            for row in api_client.get("/api/v1/appointments/queue/").data["data"]["results"]
        }
        assert appointment.pk not in ids_b

    def test_check_in_without_doctor_stays_waiting(self, api_client, receptionist_user, patient):
        api_client.force_authenticate(user=receptionist_user)
        response = api_client.post(
            "/api/v1/reception/check-in/", _triage_payload(patient), format="json"
        )
        assert response.status_code == 201, response.data
        assert response.data["data"]["queue_entry"]["status"] == QueueStatus.WAITING
        assert response.data["data"]["queue_entry"]["assigned_doctor"] is None
        assert Appointment.objects.filter(patient=patient).count() == 0

    def test_invalid_doctor_rolls_back_check_in(
        self, api_client, receptionist_user, nurse_user, patient
    ):
        api_client.force_authenticate(user=receptionist_user)
        response = api_client.post(
            "/api/v1/reception/check-in/",
            _triage_payload(patient, doctor_id=nurse_user.pk),
            format="json",
        )
        assert response.status_code == 400
        assert not WaitingQueue.objects.filter(patient=patient).exists()

    def test_busy_doctor_can_be_chosen_at_triage(
        self, receptionist_user, doctor_a, patient
    ):
        other = PatientService.create(
            {
                "first_name": "Outro",
                "last_name": "Ocupado",
                "birth_date": date(1985, 2, 2),
                "gender": "M",
                "phone": "+245955700300",
                "document_number": "ASSIGN-003",
                "document_type": "BI",
            },
            user=receptionist_user,
            emergency_contacts=[
                {
                    "name": "C",
                    "phone": "+245955700301",
                    "relationship": "CONJUGE",
                    "is_primary": True,
                }
            ],
        )
        busy = AppointmentService.criar_consulta(
            patient_id=other.pk,
            user=receptionist_user,
            doctor_id=doctor_a.pk,
        )
        busy.status = AppointmentStatus.EM_CONSULTA
        busy.consultation_date = timezone.localdate()
        busy.save(update_fields=["status", "consultation_date"])

        check_in = ReceptionService.check_in(
            patient.pk, receptionist_user, doctor_id=doctor_a.pk
        )
        appointment = Appointment.objects.get(patient=patient)
        assert appointment.doctor_id == doctor_a.pk
        assert appointment.status == AppointmentStatus.EM_ESPERA
        assert check_in.queue_entry.status == QueueStatus.IN_SERVICE

    def test_options_report_assigned_doctor(
        self, api_client, receptionist_user, doctor_a, patient
    ):
        check_in = ReceptionService.check_in(
            patient.pk, receptionist_user, doctor_id=doctor_a.pk
        )
        api_client.force_authenticate(user=receptionist_user)
        response = api_client.get(
            "/api/v1/reception/doctor-assignment-options/",
            {"patient_id": patient.pk, "check_in_id": check_in.pk},
        )
        assigned = response.data["data"]["assigned_doctor"]
        assert assigned["id"] == doctor_a.pk
        assert assigned["can_reassign"] is True


@pytest.mark.django_db
class TestReassignmentAndSchedule:
    def test_reassign_before_start(self, receptionist_user, doctor_a, doctor_b, patient):
        entry = _queue_entry(receptionist_user, patient)
        ReceptionService.assign_to_doctor(
            queue_id=entry.pk, user=receptionist_user, doctor_id=doctor_a.pk
        )
        ReceptionService.assign_to_doctor(
            queue_id=entry.pk, user=receptionist_user, doctor_id=doctor_b.pk
        )
        appointment = Appointment.objects.get(patient=patient)
        assert appointment.doctor_id == doctor_b.pk
        assert Appointment.objects.filter(patient=patient).count() == 1
        assert AuditLog.objects.filter(action=AuditAction.RECEPTION_ASSIGN_DOCTOR).count() >= 2

    def test_reassign_blocked_after_start(
        self, api_client, receptionist_user, doctor_a, doctor_b, patient
    ):
        entry = _queue_entry(receptionist_user, patient)
        ReceptionService.assign_to_doctor(
            queue_id=entry.pk, user=receptionist_user, doctor_id=doctor_a.pk
        )
        appointment = Appointment.objects.get(patient=patient)
        api_client.force_authenticate(user=doctor_a)
        assert api_client.post(f"/api/v1/appointments/{appointment.pk}/start/").status_code == 200
        with pytest.raises(ValueError, match="já foi iniciada"):
            ReceptionService.assign_to_doctor(
                queue_id=entry.pk, user=receptionist_user, doctor_id=doctor_b.pk
            )
        appointment.refresh_from_db()
        assert appointment.doctor_id == doctor_a.pk

    def test_marcacao_preserves_doctor(self, receptionist_user, doctor_a, patient):
        when = timezone.now() + timedelta(hours=2)
        appointment = AppointmentService.criar_consulta(
            patient_id=patient.pk,
            user=receptionist_user,
            doctor_id=doctor_a.pk,
            scheduled_at=when,
        )
        appointment = AppointmentService.confirmar_chegada(appointment.pk, receptionist_user)
        assert appointment.check_in_id
        opts = ReceptionService.get_doctor_assignment_options(
            patient.pk, check_in_id=appointment.check_in_id
        )
        assert opts["scheduled_doctor"] is not None
        assert opts["scheduled_doctor"]["id"] == doctor_a.pk

        entry = WaitingQueue.objects.get(check_in_id=appointment.check_in_id)
        ReceptionService.assign_to_doctor(
            queue_id=entry.pk, user=receptionist_user, doctor_id=doctor_a.pk
        )
        appointment.refresh_from_db()
        assert appointment.doctor_id == doctor_a.pk
        assert Appointment.objects.filter(patient=patient).count() == 1

    def test_queue_shows_assigned_doctor(
        self, api_client, receptionist_user, doctor_a, patient
    ):
        entry = _queue_entry(receptionist_user, patient)
        ReceptionService.assign_to_doctor(
            queue_id=entry.pk, user=receptionist_user, doctor_id=doctor_a.pk
        )
        api_client.force_authenticate(user=receptionist_user)
        response = api_client.get("/api/v1/reception/queue/")
        assert response.status_code == 200
        row = next(r for r in response.data["data"]["results"] if r["id"] == entry.pk)
        assert row["assigned_doctor"]["id"] == doctor_a.pk
        assert "Silva" in row["assigned_doctor"]["full_name"]

    def test_queue_filter_by_doctor(
        self, api_client, receptionist_user, doctor_a, doctor_b, patient
    ):
        entry = _queue_entry(receptionist_user, patient)
        ReceptionService.assign_to_doctor(
            queue_id=entry.pk, user=receptionist_user, doctor_id=doctor_a.pk
        )
        api_client.force_authenticate(user=receptionist_user)
        filtered = api_client.get("/api/v1/reception/queue/", {"doctor": doctor_a.pk})
        assert any(r["id"] == entry.pk for r in filtered.data["data"]["results"])
        other = api_client.get("/api/v1/reception/queue/", {"doctor": doctor_b.pk})
        assert all(r["id"] != entry.pk for r in other.data["data"]["results"])


@pytest.mark.django_db
class TestReceptionClinicalStillBlocked:
    def test_cannot_start_or_write_clinical(
        self, api_client, receptionist_user, doctor_a, patient
    ):
        entry = _queue_entry(receptionist_user, patient)
        ReceptionService.assign_to_doctor(
            queue_id=entry.pk, user=receptionist_user, doctor_id=doctor_a.pk
        )
        appointment = Appointment.objects.get(patient=patient)
        api_client.force_authenticate(user=receptionist_user)
        assert api_client.post(f"/api/v1/appointments/{appointment.pk}/start/").status_code == 403
        assert (
            api_client.get(f"/api/v1/appointments/{appointment.pk}/clinical/").status_code
            == 403
        )
        assert (
            api_client.post(
                f"/api/v1/patients/{patient.pk}/allergies/",
                {"allergen": "X", "severity": "LEVE"},
                format="json",
            ).status_code
            == 403
        )


@pytest.mark.django_db
class TestMarcacaoNoAtendimento:
    """Utente com marcação para hoje faz o Atendimento normal: sem consulta duplicada."""

    def _marcar(self, receptionist_user, patient, doctor, *, days=0):
        when = timezone.now() + timedelta(days=days, minutes=30)
        return AppointmentService.criar_consulta(
            patient_id=patient.pk, user=receptionist_user, doctor_id=doctor.pk, scheduled_at=when
        )

    def test_options_show_booking_and_suggest_booked_doctor(
        self, receptionist_user, doctor_a, doctor_b, patient
    ):
        marcacao = self._marcar(receptionist_user, patient, doctor_b)
        opts = ReceptionService.get_doctor_assignment_options(patient.pk)
        assert opts["marcacao_hoje"]["id"] == marcacao.pk
        assert opts["marcacao_hoje"]["doctor_id"] == doctor_b.pk
        assert opts["suggested_doctor_id"] == doctor_b.pk

    def test_triage_with_doctor_reuses_booking(
        self, api_client, receptionist_user, doctor_a, patient
    ):
        marcacao = self._marcar(receptionist_user, patient, doctor_a)
        check_in = ReceptionService.check_in(patient.pk, receptionist_user, doctor_id=doctor_a.pk)

        assert Appointment.objects.filter(patient=patient).count() == 1
        marcacao.refresh_from_db()
        assert marcacao.check_in_id == check_in.pk
        assert marcacao.status == AppointmentStatus.EM_ESPERA
        assert marcacao.doctor_id == doctor_a.pk

        api_client.force_authenticate(user=doctor_a)
        fila = api_client.get("/api/v1/appointments/queue/").data["data"]["results"]
        assert any(row["id"] == marcacao.pk for row in fila)

    def test_triage_can_change_booked_doctor(
        self, receptionist_user, doctor_a, doctor_b, patient
    ):
        marcacao = self._marcar(receptionist_user, patient, doctor_a)
        ReceptionService.check_in(patient.pk, receptionist_user, doctor_id=doctor_b.pk)
        marcacao.refresh_from_db()
        assert marcacao.doctor_id == doctor_b.pk
        assert Appointment.objects.filter(patient=patient).count() == 1

    def test_nurse_triage_links_booking_then_reception_assigns(
        self, receptionist_user, nurse_user, doctor_a, patient
    ):
        marcacao = self._marcar(receptionist_user, patient, doctor_a)
        check_in = ReceptionService.check_in(patient.pk, nurse_user)
        marcacao.refresh_from_db()
        assert marcacao.check_in_id == check_in.pk
        assert marcacao.status == AppointmentStatus.AGENDADA  # ainda sem médico confirmado

        entry = WaitingQueue.objects.get(check_in=check_in)
        ReceptionService.assign_to_doctor(queue_id=entry.pk, user=receptionist_user, doctor_id=doctor_a.pk)
        marcacao.refresh_from_db()
        assert marcacao.status == AppointmentStatus.EM_ESPERA
        assert Appointment.objects.filter(patient=patient).count() == 1

    def test_booking_for_tomorrow_is_not_linked(self, receptionist_user, doctor_a, patient):
        amanha = self._marcar(receptionist_user, patient, doctor_a, days=1)
        ReceptionService.check_in(patient.pk, receptionist_user, doctor_id=doctor_a.pk)
        amanha.refresh_from_db()
        assert amanha.check_in_id is None
        assert amanha.status == AppointmentStatus.AGENDADA
        assert Appointment.objects.filter(patient=patient).count() == 2


@pytest.mark.django_db
class TestPagamentoNaFilaDoMedico:
    def test_doctor_queue_shows_payment_status(
        self, api_client, receptionist_user, doctor_a, patient, servico
    ):
        ReceptionService.check_in(patient.pk, receptionist_user, doctor_id=doctor_a.pk)
        api_client.force_authenticate(user=doctor_a)

        def estado():
            fila = api_client.get("/api/v1/appointments/queue/").data["data"]["results"]
            return next(r for r in fila if r["patient"]["id"] == patient.pk)["pagamento_hoje"]

        assert estado() == "POR_PAGAR"

        fatura = BillingService.gerar_fatura(
            receptionist_user,
            paciente_id=patient.pk,
            itens=[{"servico_id": servico.pk, "quantidade": 1}],
        )
        parcial = BillingService.registar_pagamento(
            fatura.pk, receptionist_user, valor=Decimal("4000"), metodo_pagamento="DINHEIRO"
        )
        BillingService.confirmar_pagamento(parcial.pk, receptionist_user)
        assert estado() == "PARCIAL"

        resto = BillingService.registar_pagamento(
            fatura.pk, receptionist_user, valor=Decimal("6000"), metodo_pagamento="DINHEIRO"
        )
        BillingService.confirmar_pagamento(resto.pk, receptionist_user)
        assert estado() == "PAGO"

        painel = api_client.get("/api/v1/dashboard/consultas/").data["data"]
        assert painel["proxima_consulta"]["pagamento_hoje"] == "PAGO"
