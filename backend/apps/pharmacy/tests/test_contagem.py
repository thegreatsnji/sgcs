"""Contagem física feita pela enfermagem."""

import pytest
from django.contrib.auth import get_user_model

from apps.authentication.models import UserRole
from apps.pharmacy.models import MedicamentoUrgencia, MovimentoStockUrgencia


@pytest.fixture
def item(db):
    return MedicamentoUrgencia.objects.create(codigo="T-1", nome="Adrenalina", unidade="ampola")


@pytest.fixture
def api(api_client):
    api_client.force_authenticate(
        get_user_model().objects.create_user(
            email="enf.contagem@test.gw", password="Enf@12345", role=UserRole.ENFERMEIRO
        )
    )
    return api_client


def _contar(api, item, **dados):
    resposta = api.post(f"/api/v1/stock/items/{item.pk}/contagem/", dados, format="json")
    assert resposta.status_code == 200, resposta.data
    return resposta.data["data"]["item"]


@pytest.mark.django_db
def test_confirmar_e_depois_corrigir(api, item):
    assert item.stock_inicial_por_confirmar
    dados = _contar(api, item, quantidade=20, validade="2027-05-31")
    assert dados["quantidade_stock"] == 20
    assert dados["stock_inicial_por_confirmar"] is False
    item.refresh_from_db()
    assert str(item.validade) == "2027-05-31"

    # Enganou-se: volta a contar. Sem validade enviada, a anterior mantém-se.
    assert _contar(api, item, quantidade=12)["quantidade_stock"] == 12
    item.refresh_from_db()
    assert str(item.validade) == "2027-05-31"
    movimentos = list(item.movimentos.order_by("id").values_list("tipo", "quantidade_depois", "motivo"))
    assert movimentos == [("ENTRADA", 20, "Stock inicial"), ("AJUSTE", 12, "Contagem física")]

    # A mesma quantidade não enche o histórico.
    _contar(api, item, quantidade=12, validade=None)
    item.refresh_from_db()
    assert item.validade is None
    assert MovimentoStockUrgencia.objects.filter(medicamento=item).count() == 2


@pytest.mark.django_db
def test_confirmar_zero(api, item):
    dados = _contar(api, item, quantidade=0)
    assert dados["quantidade_stock"] == 0
    assert dados["stock_inicial_por_confirmar"] is False
    mov = item.movimentos.get()
    assert (mov.tipo, mov.quantidade, mov.quantidade_depois) == ("AJUSTE", 0, 0)
    assert _contar(api, item, quantidade=5)["quantidade_stock"] == 5


@pytest.mark.django_db
def test_recusa_negativos_e_outros_perfis(api, api_client, item):
    url = f"/api/v1/stock/items/{item.pk}/contagem/"
    assert api.post(url, {"quantidade": -1}, format="json").status_code == 400
    assert api.post(url, {}, format="json").status_code == 400
    medico = get_user_model().objects.create_user(
        email="med.contagem@test.gw", password="Med@12345", role=UserRole.MEDICO
    )
    api_client.force_authenticate(medico)
    assert api_client.post(url, {"quantidade": 5}, format="json").status_code == 403
    item.refresh_from_db()
    assert item.quantidade_stock == 0
