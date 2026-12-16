"""Exame directo (walk-in, sem consulta) e cancelamento de pedidos laboratoriais."""

from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework import status

from apps.appointments.services.clinical_record_service import ClinicalRecordService
from apps.authentication.models import UserRole
from apps.billing.constants import CATALOGO_VERSAO_ATIVA
from apps.billing.models import Servico
from apps.laboratory.billing import MSG_AGUARDA_REGULARIZACAO
from apps.laboratory.constants import PedidoLaboratorialEstado
from apps.laboratory.models import PedidoLaboratorial
from apps.laboratory.services.laboratory_result_service import LaboratoryResultService
from apps.laboratory.services.laboratory_service import LaboratoryService
from apps.patients.models import PatientHistory
from apps.patients.services.patient_service import PatientService
from apps.reception.models import WaitingQueue
from apps.reception.services.reception_service import ReceptionService

User = get_user_model()


@pytest.fixture
def lab_user(db):
    return User.objects.create_user(
        email="lab.walkin@test.gw",
        password="Lab@12345",
        first_name="Técnico",
        last_name="Directo",
        role=UserRole.LABORATORIO,
    )


@pytest.fixture
def doctor_user(db):
    return User.objects.create_user(
        email="medico.walkin@test.gw",
        password="Medico@123",
        first_name="Rui",
        last_name="Médico",
        role=UserRole.MEDICO,
    )


@pytest.fixture
def patient(db, receptionist_user):
    return PatientService.create(
        {
            "first_name": "Walk",
            "last_name": "In",
            "birth_date": date(1992, 6, 1),
            "gender": "M",
            "phone": "+245955000444",
            "document_number": "WALKIN001",
            "document_type": "BI",
        },
        user=receptionist_user,
    )


@pytest.fixture
def glicemia(db):
    return Servico.objects.create(
        codigo="LAB-GLIC-T",
        nome="Glicemia",
        categoria="LABORATORIO",
        preco=Decimal("2500"),
        preco_confirmado=True,
        versao_catalogo=CATALOGO_VERSAO_ATIVA,
    )


@pytest.fixture
def malaria(db):
    return Servico.objects.create(
        codigo="LAB-MAL-T",
        nome="Teste de malária",
        categoria="LABORATORIO",
        preco=Decimal("3000"),
        preco_confirmado=True,
        versao_catalogo=CATALOGO_VERSAO_ATIVA,
    )


def _walk_in(api_client, receptionist_user, patient, *servicos, **extra):
    api_client.force_authenticate(user=receptionist_user)
    return api_client.post(
        "/api/v1/reception/lab-walk-in/",
        {"patient_id": patient.pk, "servico_ids": [s.pk for s in servicos], **extra},
        format="json",
    )


@pytest.mark.django_db
class TestExameDirecto:
    def test_reception_creates_one_order_per_test(
        self, api_client, receptionist_user, patient, glicemia, malaria
    ):
        response = _walk_in(
            api_client, receptionist_user, patient, glicemia, malaria,
            medico_externo="Dr. Externo (Hospital Simão Mendes)",
        )
        assert response.status_code == status.HTTP_201_CREATED, response.data
        rows = response.data["data"]
        assert len(rows) == 2
        assert {r["exames"][0]["nome_exame"] for r in rows} == {"Glicemia", "Teste de malária"}
        assert all(r["origem"] == "DIRECTO" and r["consulta_id"] is None for r in rows)
        assert all(r["estado_faturacao"] == "AGUARDA_REGULARIZACAO" for r in rows)
        assert rows[0]["medico_externo"].startswith("Dr. Externo")

    def test_rejects_non_lab_service(self, api_client, receptionist_user, patient):
        consulta = Servico.objects.create(
            codigo="CONS-T",
            nome="Consulta",
            categoria="CONSULTA",
            preco=Decimal("10000"),
            preco_confirmado=True,
            versao_catalogo=CATALOGO_VERSAO_ATIVA,
        )
        response = _walk_in(api_client, receptionist_user, patient, consulta)
        assert response.status_code == status.HTTP_400_BAD_REQUEST
        assert not PedidoLaboratorial.objects.filter(paciente=patient).exists()

    def test_lab_role_cannot_create_walk_in(self, api_client, lab_user, patient, glicemia):
        response = _walk_in(api_client, lab_user, patient, glicemia)
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_full_flow_payment_gate_then_result_in_history(
        self, api_client, receptionist_user, lab_user, patient, glicemia
    ):
        pedido_id = _walk_in(api_client, receptionist_user, patient, glicemia).data["data"][0]["id"]

        # Aparece em «Exames a regularizar» da Receção.
        listed = api_client.get("/api/v1/reception/pending-clinical-lab-orders/")
        row = next(r for r in listed.data["data"] if r["origem"] == "DIRECTO")
        assert row["id"] == pedido_id and row["tipo_exame"] == "Glicemia"

        LaboratoryService.receber_pedido(pedido_id, lab_user)
        with pytest.raises(ValueError, match=MSG_AGUARDA_REGULARIZACAO):
            LaboratoryService.iniciar_processamento(pedido_id, lab_user)

        api_client.force_authenticate(user=receptionist_user)
        marked = api_client.post(
            f"/api/v1/reception/mark-lab-order-billed/{pedido_id}/?origem=DIRECTO"
        )
        assert marked.status_code == status.HTTP_200_OK
        assert marked.data["data"]["estado_faturacao"] == "REGULARIZADO"

        LaboratoryService.iniciar_processamento(pedido_id, lab_user)
        resultado = LaboratoryResultService.criar_resultado(
            pedido_id, lab_user, conclusao="Glicemia 95 mg/dL"
        )
        LaboratoryResultService.validar_resultado(resultado.pk, lab_user)

        pedido = PedidoLaboratorial.objects.get(pk=pedido_id)
        assert pedido.estado == PedidoLaboratorialEstado.CONCLUIDO
        assert PatientHistory.objects.filter(
            patient=patient, source_module="laboratory", source_id=resultado.pk
        ).exists()


@pytest.mark.django_db
class TestCancelamento:
    def test_cancel_walk_in_removes_from_settle_list(
        self, api_client, receptionist_user, lab_user, patient, glicemia
    ):
        pedido_id = _walk_in(api_client, receptionist_user, patient, glicemia).data["data"][0]["id"]

        api_client.force_authenticate(user=lab_user)
        no_reason = api_client.post(f"/api/v1/laboratory/{pedido_id}/cancel/", {}, format="json")
        assert no_reason.status_code == status.HTTP_400_BAD_REQUEST

        cancelled = api_client.post(
            f"/api/v1/laboratory/{pedido_id}/cancel/",
            {"motivo": "Amostra hemolisada; utente não volta hoje."},
            format="json",
        )
        assert cancelled.status_code == status.HTTP_200_OK
        assert cancelled.data["data"]["estado"] == "CANCELADO"
        assert cancelled.data["data"]["pode_cancelar"] is False

        api_client.force_authenticate(user=receptionist_user)
        listed = api_client.get("/api/v1/reception/pending-clinical-lab-orders/")
        assert all(r["id"] != pedido_id or r["origem"] != "DIRECTO" for r in listed.data["data"])

    def test_cancel_doctor_order_updates_consultation_order(
        self, api_client, receptionist_user, lab_user, doctor_user, patient
    ):
        check_in = ReceptionService.check_in(patient.pk, receptionist_user)
        entry = WaitingQueue.objects.get(check_in=check_in)
        ReceptionService.assign_to_doctor(
            queue_id=entry.pk, user=receptionist_user, doctor_id=doctor_user.pk
        )
        from apps.appointments.models import Appointment
        from apps.appointments.services.appointment_service import AppointmentService

        appointment = Appointment.objects.get(patient=patient)
        AppointmentService.iniciar_consulta(appointment.pk, doctor_user)
        pedido_consulta = ClinicalRecordService.adicionar_pedido_laboratorio(
            appointment.pk, doctor_user, {"tipo_exame": "Hemograma"}
        )
        pedido = PedidoLaboratorial.objects.get(pedido_consulta=pedido_consulta)

        LaboratoryService.cancelar_pedido(pedido.pk, lab_user, "Pedido em duplicado")
        pedido_consulta.refresh_from_db()
        assert pedido_consulta.estado == "CANCELADO"
        assert pedido_consulta.estado_faturacao == "NAO_APLICAVEL"

    def test_cannot_cancel_after_validation(
        self, api_client, receptionist_user, lab_user, patient, glicemia
    ):
        pedido_id = _walk_in(api_client, receptionist_user, patient, glicemia).data["data"][0]["id"]
        LaboratoryService.marcar_directo_regularizado(pedido_id)
        LaboratoryService.receber_pedido(pedido_id, lab_user)
        LaboratoryService.iniciar_processamento(pedido_id, lab_user)
        resultado = LaboratoryResultService.criar_resultado(pedido_id, lab_user, conclusao="OK")
        LaboratoryResultService.validar_resultado(resultado.pk, lab_user)

        with pytest.raises(ValueError, match="concluído|validado"):
            LaboratoryService.cancelar_pedido(pedido_id, lab_user, "Tarde demais")

    def test_reception_cannot_cancel(self, api_client, receptionist_user, patient, glicemia):
        pedido_id = _walk_in(api_client, receptionist_user, patient, glicemia).data["data"][0]["id"]
        response = api_client.post(
            f"/api/v1/laboratory/{pedido_id}/cancel/", {"motivo": "x"}, format="json"
        )
        assert response.status_code == status.HTTP_403_FORBIDDEN


def _doctor_order_with_result(receptionist_user, doctor_user, lab_user, patient, valor="950"):
    """Pedido do médico até resultado validado com um parâmetro de glicemia."""
    check_in = ReceptionService.check_in(patient.pk, receptionist_user)
    entry = WaitingQueue.objects.get(check_in=check_in)
    ReceptionService.assign_to_doctor(
        queue_id=entry.pk, user=receptionist_user, doctor_id=doctor_user.pk
    )
    from apps.appointments.models import Appointment
    from apps.appointments.services.appointment_service import AppointmentService

    appointment = Appointment.objects.get(patient=patient)
    AppointmentService.iniciar_consulta(appointment.pk, doctor_user)
    pedido_consulta = ClinicalRecordService.adicionar_pedido_laboratorio(
        appointment.pk, doctor_user, {"tipo_exame": "Glicemia"}
    )
    pedido_consulta.estado_faturacao = "REGULARIZADO"
    pedido_consulta.save(update_fields=["estado_faturacao"])
    pedido = PedidoLaboratorial.objects.get(pedido_consulta=pedido_consulta)
    LaboratoryService.receber_pedido(pedido.pk, lab_user)
    LaboratoryService.iniciar_processamento(pedido.pk, lab_user)
    resultado = LaboratoryResultService.criar_resultado(pedido.pk, lab_user, conclusao=f"Glicemia {valor}")
    LaboratoryResultService.adicionar_parametro(
        resultado.pk, lab_user, {"nome": "Glicemia", "valor": valor, "unidade": "mg/dL"}
    )
    return appointment, resultado


@pytest.mark.django_db
class TestCorreccaoResultado:
    def test_unvalidated_values_never_reach_doctor(
        self, api_client, receptionist_user, doctor_user, lab_user, patient
    ):
        appointment, _ = _doctor_order_with_result(receptionist_user, doctor_user, lab_user, patient)
        api_client.force_authenticate(user=doctor_user)
        record = api_client.get(f"/api/v1/appointments/{appointment.pk}/clinical/").data["data"]
        lab = record["resultados_laboratoriais"][0]
        assert lab["disponivel"] is False
        assert lab["parametros"] == [] and lab["conclusao"] == ""

    def test_correction_flow_doctor_sees_old_values_then_new(
        self, api_client, receptionist_user, doctor_user, lab_user, patient
    ):
        from apps.notifications.models import Notificacao

        appointment, resultado = _doctor_order_with_result(
            receptionist_user, doctor_user, lab_user, patient, valor="950"
        )
        LaboratoryResultService.validar_resultado(resultado.pk, lab_user)

        # Médico não pode corrigir; motivo é obrigatório.
        api_client.force_authenticate(user=doctor_user)
        assert api_client.post(
            f"/api/v1/laboratory/results/{resultado.pk}/correct/", {"motivo": "x"}, format="json"
        ).status_code == status.HTTP_403_FORBIDDEN
        api_client.force_authenticate(user=lab_user)
        assert api_client.post(
            f"/api/v1/laboratory/results/{resultado.pk}/correct/", {}, format="json"
        ).status_code == status.HTTP_400_BAD_REQUEST

        opened = api_client.post(
            f"/api/v1/laboratory/results/{resultado.pk}/correct/",
            {"motivo": "Erro de digitação: 950 em vez de 95"},
            format="json",
        )
        assert opened.status_code == status.HTTP_200_OK
        assert opened.data["data"]["em_correccao"] is True
        assert opened.data["data"]["editavel"] is True

        # Lab corrige o valor (resultado editável de novo).
        resultado.refresh_from_db()
        # Pelo mesmo pedido que o ecrã «Editar Resultado» faz (parâmetros incluídos).
        api_client.force_authenticate(user=lab_user)
        edited = api_client.patch(
            f"/api/v1/laboratory/results/{resultado.pk}/",
            {
                "conclusao": "Glicemia 95",
                "parametros": [{"nome": "Glicemia", "valor": "95", "unidade": "mg/dL"}],
            },
            format="json",
        )
        assert edited.status_code == status.HTTP_200_OK, edited.data
        assert edited.data["data"]["parametros"][0]["valor"] == "95"

        # Médico continua a ver os valores ANTERIORES, com aviso.
        api_client.force_authenticate(user=doctor_user)
        record = api_client.get(f"/api/v1/appointments/{appointment.pk}/clinical/").data["data"]
        lab = record["resultados_laboratoriais"][0]
        assert lab["em_correccao"] is True and lab["disponivel"] is True
        assert lab["parametros"][0]["valor"] == "950"
        assert "digitação" in lab["correccao_motivo"]
        detail = api_client.get(f"/api/v1/laboratory/results/{resultado.pk}/")
        assert detail.status_code == status.HTTP_200_OK
        assert detail.data["data"]["parametros"][0]["valor"] == "950"
        assert Notificacao.objects.filter(
            utilizador=doctor_user, titulo__startswith="Resultado em correcção"
        ).exists()

        # Nova validação aplica os valores corrigidos e fecha a correcção.
        LaboratoryResultService.validar_resultado(resultado.pk, lab_user)
        record = api_client.get(f"/api/v1/appointments/{appointment.pk}/clinical/").data["data"]
        lab = record["resultados_laboratoriais"][0]
        assert lab["em_correccao"] is False
        assert lab["parametros"][0]["valor"] == "95"
        detail = api_client.get(f"/api/v1/laboratory/results/{resultado.pk}/").data["data"]
        assert len(detail["correccoes"]) == 1
        assert detail["correccoes"][0]["valores_anteriores"]["parametros"][0]["valor"] == "950"
        assert detail["correccoes"][0]["concluida_em"] is not None
        assert Notificacao.objects.filter(
            utilizador=doctor_user, titulo__startswith="Resultado corrigido"
        ).exists()

    def test_cannot_correct_unvalidated_or_twice(
        self, receptionist_user, doctor_user, lab_user, patient
    ):
        _, resultado = _doctor_order_with_result(receptionist_user, doctor_user, lab_user, patient)
        with pytest.raises(ValueError, match="Só resultados validados"):
            LaboratoryResultService.corrigir_resultado(resultado.pk, lab_user, "cedo demais")
        LaboratoryResultService.validar_resultado(resultado.pk, lab_user)
        LaboratoryResultService.corrigir_resultado(resultado.pk, lab_user, "primeira")
        with pytest.raises(ValueError, match="já está em correcção"):
            LaboratoryResultService.corrigir_resultado(resultado.pk, lab_user, "segunda")


@pytest.mark.django_db
class TestModeloParametros:
    def test_save_template_then_new_result_gets_lines_without_values(
        self, api_client, receptionist_user, lab_user, doctor_user, patient, glicemia
    ):
        primeiro = _walk_in(api_client, receptionist_user, patient, glicemia).data["data"][0]["id"]
        LaboratoryService.marcar_directo_regularizado(primeiro)
        LaboratoryService.receber_pedido(primeiro, lab_user)
        LaboratoryService.iniciar_processamento(primeiro, lab_user)

        api_client.force_authenticate(user=lab_user)
        assert api_client.get("/api/v1/laboratory/results/template/", {"pedido": primeiro}).data["data"] is None
        res = api_client.post("/api/v1/laboratory/results/", {
            "pedido_laboratorial": primeiro,
            "parametros": [
                {"nome": "Glicemia jejum", "valor": "92", "unidade": "mg/dL", "valor_minimo": "70", "valor_maximo": "110"},
            ],
        }, format="json")
        rid = res.data["data"]["id"]

        api_client.force_authenticate(user=doctor_user)
        assert api_client.post(f"/api/v1/laboratory/results/{rid}/save-template/").status_code == 403

        api_client.force_authenticate(user=lab_user)
        saved = api_client.post(f"/api/v1/laboratory/results/{rid}/save-template/")
        assert saved.status_code == 200
        assert saved.data["data"]["parametros"] == [
            {"nome": "Glicemia jejum", "unidade": "mg/dL", "valor_minimo": "70", "valor_maximo": "110", "referencia": ""}
        ]

        segundo = _walk_in(api_client, receptionist_user, patient, glicemia).data["data"][0]["id"]
        api_client.force_authenticate(user=lab_user)
        modelo = api_client.get("/api/v1/laboratory/results/template/", {"pedido": segundo}).data["data"]
        assert modelo["nome_exame"] == "Glicemia"
        assert "valor" not in modelo["parametros"][0]
