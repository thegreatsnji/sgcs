"""Eliminar pacientes por quem tem patients.delete através de um grupo (ex.: receção)."""

import pytest

from apps.laboratory.constants import PedidoLaboratorialEstado
from apps.laboratory.models import PedidoLaboratorial
from apps.patients.models import Patient
from apps.reception.models import ReceptionCheckIn, WaitingQueue
from apps.users.models import ModulePermission, UserGroup

URL = "/api/v1/patients/"


def _novo(nome, doc=""):
    return Patient.objects.create(
        first_name=nome, last_name="Teste", gender="M", birth_date="1990-01-01",
        document_number=doc, patient_number=f"T-{nome}",
    )


@pytest.fixture
def gestor(receptionist_user, seed_rbac, api_client):
    grupo = UserGroup.objects.create(name="Gestão de pacientes")
    grupo.permissions.add(ModulePermission.objects.get(codename="patients.delete"))
    grupo.members.add(receptionist_user)
    api_client.force_authenticate(user=receptionist_user)
    return receptionist_user


@pytest.mark.django_db
def test_rececao_sem_grupo_nao_elimina(api_client, receptionist_user, seed_rbac):
    paciente = _novo("A")
    api_client.force_authenticate(user=receptionist_user)
    assert api_client.delete(f"{URL}{paciente.pk}/").status_code == 403


@pytest.mark.django_db
def test_elimina_e_liberta_documento(api_client, gestor):
    repetido, certo = _novo("Repetido", "DOC-1"), _novo("Certo")
    assert api_client.delete(f"{URL}{repetido.pk}/").status_code == 200
    repetido.refresh_from_db()
    assert repetido.is_deleted  # continua guardado na base de dados
    assert api_client.get(f"{URL}{repetido.pk}/").status_code == 404

    r = api_client.patch(f"{URL}{certo.pk}/", {"document_number": "DOC-1", "document_type": "BI"}, format="json")
    assert r.status_code == 200, r.data
    # Repor o repetido criaria dois com o mesmo documento.
    assert api_client.post(f"{URL}{repetido.pk}/activate/").status_code == 400
    repetido.refresh_from_db()
    assert repetido.is_deleted


@pytest.mark.django_db
def test_recusa_com_trabalho_em_aberto(api_client, gestor):
    na_fila, no_lab = _novo("Fila"), _novo("Lab")
    entrada = ReceptionCheckIn.objects.create(patient=na_fila, receptionist=gestor)
    WaitingQueue.objects.create(patient=na_fila, check_in=entrada, position=1)
    pedido = PedidoLaboratorial.objects.create(
        paciente=no_lab, numero_pedido="T-LAB-1", registado_por=gestor, estado=PedidoLaboratorialEstado.PENDENTE
    )
    for paciente, motivo in ((na_fila, "fila"), (no_lab, "laboratório")):
        r = api_client.delete(f"{URL}{paciente.pk}/")
        assert r.status_code == 400 and motivo in str(r.data)
        paciente.refresh_from_db()
        assert not paciente.is_deleted
    PedidoLaboratorial.objects.filter(pk=pedido.pk).update(estado=PedidoLaboratorialEstado.CANCELADO)
    assert api_client.delete(f"{URL}{no_lab.pk}/").status_code == 200
