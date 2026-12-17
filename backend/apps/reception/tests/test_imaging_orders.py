"""Pedidos de imagiologia do médico chegam à Receção para cobrança."""

from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone

from apps.appointments.constants import AppointmentStatus
from apps.appointments.models import Appointment, PedidoImagiologia
from apps.audit_logs.models import AuditAction, AuditLog
from apps.authentication.models import UserRole
from apps.billing.constants import CATALOGO_VERSAO_ATIVA
from apps.billing.models import Servico
from apps.patients.services.patient_service import PatientService

LISTA = "/api/v1/reception/pending-clinical-lab-orders/"


@pytest.fixture
def medico(db, seed_rbac):
    return get_user_model().objects.create_user(
        email="med.img@test.gw", password="Medico@123", first_name="Rui", last_name="M", role=UserRole.MEDICO
    )


@pytest.fixture
def consulta(medico, receptionist_user):
    patient = PatientService.create(
        {
            "first_name": "Eco",
            "last_name": "Teste",
            "birth_date": date(1990, 1, 1),
            "gender": "F",
            "phone": "+245955000555",
        },
        user=receptionist_user,
    )
    return Appointment.objects.create(
        patient=patient, doctor=medico, appointment_number="CON-IMG-1", scheduled_at=timezone.now(),
        consultation_date=timezone.localdate(), status=AppointmentStatus.EM_CONSULTA,
        started_at=timezone.now(), created_by=medico,
    )


def _servico(codigo, categoria, **extra):
    return Servico.objects.create(
        codigo=codigo, nome=f"Serviço {codigo}", categoria=categoria, preco=Decimal("1"),
        **{"preco_confirmado": True, "versao_catalogo": CATALOGO_VERSAO_ATIVA, **extra},
    )


@pytest.fixture
def eco(db):
    return _servico("ECO-T", "ECOGRAFIA")


def _pedir(api_client, medico, consulta, **dados):
    api_client.force_authenticate(user=medico)
    return api_client.post(f"/api/v1/appointments/{consulta.pk}/imaging/", dados, format="json")


def _lista(api_client, user, estado=""):
    api_client.force_authenticate(user=user)
    return api_client.get(LISTA, {"estado_faturacao": estado}).data["data"]


@pytest.mark.django_db
class TestImagiologiaNaRececao:
    def test_pedido_do_catalogo_aparece_e_fica_pago(self, api_client, medico, receptionist_user, consulta, eco):
        r = _pedir(api_client, medico, consulta, servico_id=eco.pk)
        assert r.status_code == 201
        assert r.data["data"]["pedidos_imagiologia"][0]["estado_faturacao"] == "AGUARDA_REGULARIZACAO"
        (linha,) = _lista(api_client, receptionist_user)
        assert linha["origem"] == "IMAGIOLOGIA"
        assert linha["tipo_exame"] == eco.nome
        assert linha["servico"]["id"] == eco.pk

        url = f"/api/v1/reception/mark-lab-order-billed/{linha['id']}/?origem=IMAGIOLOGIA"
        assert api_client.post(url, {}, format="json").status_code == 200
        assert _lista(api_client, receptionist_user) == []
        assert PedidoImagiologia.objects.get().estado_faturacao == "REGULARIZADO"
        # Pago: já não se cancela.
        assert api_client.post(f"/api/v1/reception/imaging-orders/{linha['id']}/cancel/").status_code == 400

    def test_mesmo_numero_nao_confunde_laboratorio_e_imagiologia(
        self, api_client, medico, receptionist_user, consulta, eco
    ):
        _pedir(api_client, medico, consulta, servico_id=eco.pk)
        api_client.post(f"/api/v1/appointments/{consulta.pk}/laboratory/", {"tipo_exame": "Glicemia"}, format="json")
        linhas = {x["origem"]: x for x in _lista(api_client, receptionist_user)}
        assert set(linhas) == {"CONSULTA", "IMAGIOLOGIA"}
        api_client.post(
            f"/api/v1/reception/mark-lab-order-billed/{linhas['IMAGIOLOGIA']['id']}/?origem=IMAGIOLOGIA",
            {}, format="json",
        )
        assert [x["origem"] for x in _lista(api_client, receptionist_user)] == ["CONSULTA"]

    def test_texto_livre_e_servico_de_outra_categoria(self, api_client, medico, receptionist_user, consulta):
        assert _pedir(api_client, medico, consulta, tipo_exame="Raio-X tórax").status_code == 201
        assert _lista(api_client, receptionist_user)[0]["servico"] is None
        lab = _servico("LAB-T", "LABORATORIO")
        assert _pedir(api_client, medico, consulta, servico_id=lab.pk).status_code == 400
        assert _pedir(api_client, medico, consulta).status_code == 400

    def test_cancelar(self, api_client, medico, receptionist_user, consulta, eco):
        _pedir(api_client, medico, consulta, servico_id=eco.pk)
        pedido = PedidoImagiologia.objects.get()
        url = f"/api/v1/reception/imaging-orders/{pedido.pk}/cancel/"
        assert api_client.post(url).status_code == 403  # médico não gere a cobrança
        api_client.force_authenticate(user=receptionist_user)
        assert api_client.post(url).status_code == 200
        assert _lista(api_client, receptionist_user) == []
        assert _lista(api_client, receptionist_user, "TODOS") == []
        assert AuditLog.objects.filter(action=AuditAction.RECEPTION_CANCEL).count() == 1
        marcar = f"/api/v1/reception/mark-lab-order-billed/{pedido.pk}/?origem=IMAGIOLOGIA"
        assert api_client.post(marcar, {}, format="json").status_code == 400

    def test_catalogo_so_ecografias_cobraveis(self, api_client, medico, receptionist_user, eco):
        _servico("LAB-T", "LABORATORIO")
        _servico("ECO-X", "ECOGRAFIA", preco_confirmado=False)
        api_client.force_authenticate(user=medico)
        r = api_client.get("/api/v1/appointments/imaging-catalog/")
        assert [s["codigo"] for s in r.data["data"]] == ["ECO-T"]
        assert "preco" not in r.data["data"][0]
        api_client.force_authenticate(user=receptionist_user)
        assert api_client.get("/api/v1/appointments/imaging-catalog/").status_code == 403
