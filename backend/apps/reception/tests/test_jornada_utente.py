"""Regressões encontradas no teste completo da jornada do utente."""

from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone

from apps.appointments.constants import PedidoLaboratorioEstadoFaturacao
from apps.appointments.models import Appointment, PedidoLaboratorio
from apps.authentication.models import UserRole
from apps.billing.constants import CATALOGO_VERSAO_ATIVA
from apps.billing.models import Servico
from apps.patients.services.patient_service import PatientService


def _user(email, role):
    return get_user_model().objects.create_user(
        email=email, password="Jornada@123", first_name="Teste", last_name="Jornada", role=role
    )


@pytest.fixture
def rececao(db):
    return _user("rececao.jornada@test.gw", UserRole.RECECIONISTA)


@pytest.fixture
def medico(db):
    return _user("medico.jornada@test.gw", UserRole.MEDICO)


@pytest.fixture
def admin(db):
    return _user("admin.jornada@test.gw", UserRole.ADMINISTRADOR)


@pytest.fixture
def utente(rececao):
    return PatientService.create(
        {
            "first_name": "Fatu",
            "last_name": "Exemplo",
            "birth_date": date(1990, 5, 10),
            "gender": "F",
            "phone": "+245955123456",
        },
        user=rececao,
    )


def _servico(codigo, **kwargs):
    defaults = {
        "nome": codigo,
        "categoria": "LABORATORIO",
        "preco": Decimal("4000"),
        "preco_confirmado": True,
        "versao_catalogo": CATALOGO_VERSAO_ATIVA,
    }
    return Servico.objects.create(codigo=codigo, **{**defaults, **kwargs})


@pytest.mark.django_db
class TestJornadaUtente:
    def test_marcar_exame_como_pago_com_corpo_null(self, api_client, rececao, medico, utente):
        consulta = Appointment.objects.create(
            patient=utente,
            doctor=medico,
            appointment_number="CON-J-1",
            scheduled_at=timezone.now(),
            created_by=rececao,
        )
        pedido = PedidoLaboratorio.objects.create(
            consulta=consulta, tipo_exame="Glicemia", solicitado_por=medico
        )
        api_client.force_authenticate(rececao)
        r = api_client.post(
            f"/api/v1/reception/mark-lab-order-billed/{pedido.pk}/",
            data="null",
            content_type="application/json",
        )
        assert r.status_code == 200, r.content
        pedido.refresh_from_db()
        assert pedido.estado_faturacao == PedidoLaboratorioEstadoFaturacao.REGULARIZADO

    @pytest.mark.parametrize("formato", ["%Y-%m-%dT%H:%M", "%Y-%m-%dT%H:%M:%S.000Z", "%d/%m/%Y %H:%M"])
    def test_marcar_e_reagendar_consulta(self, api_client, rececao, utente, formato):
        quando = (timezone.localtime() + timedelta(days=3)).replace(
            hour=10, minute=30, second=0, microsecond=0
        )
        api_client.force_authenticate(rececao)
        r = api_client.post(
            "/api/v1/appointments/",
            {"patient_id": utente.pk, "scheduled_at": quando.strftime(formato)},
            format="json",
        )
        assert r.status_code == 201, r.content
        consulta = Appointment.objects.get(pk=r.data["data"]["id"])
        assert consulta.scheduled_at == quando
        assert consulta.consultation_date == quando.date()

        novo = quando + timedelta(days=1)
        r = api_client.patch(
            f"/api/v1/appointments/{consulta.pk}/",
            {"scheduled_at": novo.strftime(formato)},
            format="json",
        )
        assert r.status_code == 200, r.content
        consulta.refresh_from_db()
        assert consulta.scheduled_at == novo

    def test_servico_criado_pelo_admin_aparece_na_faturacao(self, api_client, admin, rececao):
        api_client.force_authenticate(admin)
        r = api_client.post(
            "/api/v1/billing/services/",
            {"codigo": "NOVO-1", "nome": "Serviço novo", "categoria": "CONSULTA", "preco": "2500"},
            format="json",
        )
        assert r.status_code == 201, r.content
        api_client.force_authenticate(rececao)
        r = api_client.get("/api/v1/billing/services/", {"activo": "true", "operacional": "true"})
        assert "NOVO-1" in [s["codigo"] for s in r.data["data"]["results"]]

    def test_medico_ve_catalogo_de_exames_sem_precos(self, api_client, medico):
        _servico("LAB-OK")
        _servico("LAB-INACTIVO", activo=False)
        _servico("LAB-SEM-PRECO", preco_confirmado=False)
        _servico("CONS-1", categoria="CONSULTA")
        api_client.force_authenticate(medico)
        r = api_client.get("/api/v1/appointments/laboratory-catalog/")
        assert r.status_code == 200, r.content
        assert [set(s) for s in r.data["data"]] == [{"id", "codigo", "nome"}]
        assert r.data["data"][0]["codigo"] == "LAB-OK"

    def test_catalogo_de_exames_fechado_a_quem_nao_pede(self, api_client, rececao):
        api_client.force_authenticate(rececao)
        assert api_client.get("/api/v1/appointments/laboratory-catalog/").status_code == 403
