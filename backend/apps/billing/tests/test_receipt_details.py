"""Dados obrigatórios no recibo impresso."""

from datetime import date

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone

from apps.appointments.models import Appointment
from apps.billing.models import Fatura, Pagamento, Recibo
from apps.billing.services.receipt_print_service import build_receipt_print_context
from apps.patients.services.patient_service import PatientService
from apps.settings.services.settings_service import SettingsService

User = get_user_model()


@pytest.mark.django_db
def test_recibo_traz_dados_da_clinica_medico_hora_e_referencia(receptionist_user):
    doctor_user = User.objects.create_user(
        email="med.recibo@example.test", password="x", first_name="Ana", last_name="Teste", role="MEDICO"
    )
    patient = PatientService.create(
        {"first_name": "Rec", "last_name": "Ibo", "birth_date": date(1990, 1, 1), "gender": "M",
         "phone": "+245955000997", "document_number": "REC001", "document_type": "BI"},
        user=receptionist_user,
    )
    SettingsService.update_clinic_profile(
        {"nif": "123", "morada": "Rua X", "cidade": "Bissau", "telefone": "111", "telemovel": "222"}
    )
    consulta = Appointment.objects.create(
        patient=patient, doctor=doctor_user, appointment_number="REC-T-1",
        scheduled_at=timezone.now(), consultation_date=timezone.localdate(), created_by=doctor_user,
    )
    fatura = Fatura.objects.create(numero="FAT-T-1", paciente=patient, consulta=consulta, total=10)
    pagamento = Pagamento.objects.create(
        fatura=fatura, valor=10, referencia="TX9", recebido_por=receptionist_user
    )
    recibo = Recibo.objects.create(numero="REC-2026-000901", pagamento=pagamento)
    ctx = build_receipt_print_context(recibo)

    assert ctx["clinica"]["nif"] == "123"
    assert ctx["clinica"]["morada"] == "Rua X, Bissau"
    assert ctx["clinica"]["telefone"] == "111 / 222"
    assert ctx["medico"]["nome"] == doctor_user.get_full_name()
    assert ctx["pagamento"]["referencia"] == "TX9"
    assert ctx["recibo"]["data_emissao"]["hora"] == f"{timezone.localtime(recibo.emitido_em):%H:%M}"

    # Pagamento antes da consulta (fatura sem consulta): médico do dia, só se houver um.
    fatura.consulta = None
    fatura.save()
    assert build_receipt_print_context(recibo)["medico"]["nome"] == doctor_user.get_full_name()
    Appointment.objects.filter(pk=consulta.pk).update(status="CANCELADA")
    assert build_receipt_print_context(recibo)["medico"]["nome"] == ""
