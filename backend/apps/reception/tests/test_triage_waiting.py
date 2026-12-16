"""Lista de utentes à espera de triagem (Receção → Enfermagem)."""

from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone

from apps.authentication.models import UserRole
from apps.patients.models import Patient
from apps.reception.constants import TRIAGE_WAITING_MAX_HOURS, EsperaTriagemEstado
from apps.reception.models import EsperaTriagem

URL = "/api/v1/reception/triage-waiting/"


@pytest.fixture
def enfermeira(db, seed_rbac):
    return get_user_model().objects.create_user(
        email="enf@test.gw", password="Enfermeira@123", first_name="Eva", last_name="Enf", role=UserRole.ENFERMEIRO
    )


@pytest.fixture
def utentes(db, receptionist_user):
    from apps.patients.services.patient_service import PatientService

    return [
        PatientService.create(
            {
                "first_name": nome,
                "last_name": "Teste",
                "birth_date": timezone.localdate() - timedelta(days=365 * 30 + i),
                "gender": "F",
                "phone": f"+24595511122{i}",
            },
            user=receptionist_user,
        )
        for i, nome in enumerate(("Ana", "Bia", "Carla"))
    ]


def _enviar(api_client, user, patient, **extra):
    api_client.force_authenticate(user=user)
    return api_client.post(URL, {"patient_id": patient.pk, **extra}, format="json")


def _nomes(api_client, user):
    api_client.force_authenticate(user=user)
    return [e["patient_name"].split()[0] for e in api_client.get(URL).data["data"]]


@pytest.mark.django_db
class TestEsperaTriagem:
    def test_urgente_primeiro_depois_por_chegada(self, api_client, receptionist_user, enfermeira, utentes):
        ana, bia, carla = utentes
        assert _enviar(api_client, receptionist_user, ana).status_code == 201
        _enviar(api_client, receptionist_user, bia)
        _enviar(api_client, receptionist_user, carla, urgente=True)
        assert _nomes(api_client, enfermeira) == ["Carla", "Ana", "Bia"]

    def test_enviar_duas_vezes_nao_duplica_mas_pode_tornar_urgente(
        self, api_client, receptionist_user, enfermeira, utentes
    ):
        _enviar(api_client, receptionist_user, utentes[0])
        _enviar(api_client, receptionist_user, utentes[0], urgente=True)
        espera = EsperaTriagem.objects.get()
        assert espera.urgente is True

    def test_triagem_tira_da_lista(self, api_client, receptionist_user, enfermeira, utentes):
        ana = utentes[0]
        _enviar(api_client, receptionist_user, ana)
        api_client.force_authenticate(user=enfermeira)
        r = api_client.post("/api/v1/reception/check-in/", {"patient_id": ana.pk}, format="json")
        assert r.status_code == 201
        assert _nomes(api_client, enfermeira) == []
        espera = EsperaTriagem.objects.get()
        assert espera.estado == EsperaTriagemEstado.FEITA
        assert espera.check_in_id == r.data["data"]["check_in"]["id"]
        # Já na fila: não volta a ser enviada.
        assert _enviar(api_client, receptionist_user, ana).status_code == 400

    def test_retirar_e_voltar_a_enviar(self, api_client, receptionist_user, enfermeira, utentes):
        pk = _enviar(api_client, receptionist_user, utentes[0]).data["data"]["id"]
        api_client.force_authenticate(user=enfermeira)
        assert api_client.post(f"{URL}{pk}/remove/").status_code == 200
        assert _nomes(api_client, enfermeira) == []
        assert _enviar(api_client, receptionist_user, utentes[0]).status_code == 201

    def test_espera_antiga_desaparece_e_nao_bloqueia(self, api_client, receptionist_user, enfermeira, utentes):
        _enviar(api_client, receptionist_user, utentes[0])
        EsperaTriagem.objects.update(enviado_em=timezone.now() - timedelta(hours=TRIAGE_WAITING_MAX_HOURS, minutes=1))
        assert _nomes(api_client, enfermeira) == []
        assert _enviar(api_client, receptionist_user, utentes[0]).status_code == 201
        assert _nomes(api_client, enfermeira) == ["Ana"]

    def test_permissoes_e_utente_eliminado(self, api_client, receptionist_user, enfermeira, utentes):
        assert _enviar(api_client, enfermeira, utentes[0]).status_code == 403
        medico = get_user_model().objects.create_user(
            email="med@test.gw", password="Medico@123", first_name="M", last_name="D", role=UserRole.MEDICO
        )
        api_client.force_authenticate(user=medico)
        assert api_client.get(URL).status_code == 403
        _enviar(api_client, receptionist_user, utentes[0])
        Patient.objects.filter(pk=utentes[0].pk).update(is_deleted=True)
        assert _nomes(api_client, enfermeira) == []
        assert _enviar(api_client, receptionist_user, utentes[0]).status_code == 404
