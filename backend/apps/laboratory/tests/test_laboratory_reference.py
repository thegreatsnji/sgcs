"""Referências, modelos por sexo e configuração inicial do laboratório."""

import csv
from datetime import date
from decimal import Decimal
from io import StringIO
from pathlib import Path

import pytest
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command

from apps.authentication.models import UserRole
from apps.billing.models import Servico
from apps.laboratory.catalogo_padrao import EXAMES, MODELOS
from apps.laboratory.constants import EXAM_CATEGORY_LABELS, PedidoLaboratorialEstado
from apps.laboratory.models import ExameLaboratorial, ModeloParametrosExame, PedidoLaboratorial
from apps.laboratory.services.laboratory_service import LaboratoryService
from apps.laboratory.services.reference_service import interpretar
from apps.patients.services.patient_service import PatientService
from apps.settings.models import TipoExameLaboratorio

User = get_user_model()


@pytest.mark.parametrize(
    ("valor", "minimo", "maximo", "referencia", "esperado"),
    [
        # intervalo completo, com ponto ou vírgula
        ("13.5", "11", "16.5", "", "NORMAL"),
        ("45,1", "45,0", "65", "", "NORMAL"),
        ("10,9", "11", "16.5", "", "BAIXO"),
        ("17", "11", "16.5", "", "ALTO"),
        ("11", "11", "16.5", "", "NORMAL"),
        # um só limite
        ("3", "", "5", "", "NORMAL"),
        ("7", "", "5", "", "ALTO"),
        ("3", "4", "", "", "BAIXO"),
        ("9", "4", "", "", "NORMAL"),
        ("0", "0", "1.1", "", "NORMAL"),
        # valores fora da escala do aparelho
        ("<0.5", "", "5", "", "NORMAL"),
        ("<5", "7", "11", "", "BAIXO"),
        (">200", "0", "100", "", "ALTO"),
        (">50", "0", "100", "", "NAO_AVALIADO"),
        # qualitativos
        ("Negativo", "", "", "Negativo", "NORMAL"),
        ("não reagente", "", "", "Negativo", "NORMAL"),
        ("Positivo", "", "", "Negativo", "ALTERADO"),
        ("REAGENTE", "", "", "Negativo", "ALTERADO"),
        ("++", "", "", "Negativo", "ALTERADO"),
        ("Indeterminado", "", "", "Negativo", "NAO_AVALIADO"),
        ("Positivo 1/80", "", "", "Negativo", "NAO_AVALIADO"),
        # nunca «Normal» sem comparação
        ("Positivo", "", "", "", "NAO_AVALIADO"),
        ("178", "", "", "", "NAO_AVALIADO"),
        ("Positivo", "0", "5", "", "NAO_AVALIADO"),
        ("0.2", "1.10", "0.50", "", "NAO_AVALIADO"),
        ("5", "abc", "10", "", "NAO_AVALIADO"),
        ("", "1", "5", "", "NAO_AVALIADO"),
    ],
)
def test_interpretar(valor, minimo, maximo, referencia, esperado):
    assert interpretar(valor, minimo, maximo, referencia) == esperado


def _catalogo_v1() -> dict[str, str]:
    caminho = Path(settings.BASE_DIR) / "data" / "releases" / "catalogo_sauvida_v1.csv"
    with caminho.open(encoding="utf-8-sig", newline="") as ficheiro:
        return {
            linha["codigo"]: linha["nome"]
            for linha in csv.DictReader(ficheiro)
            if linha["categoria"] == "LABORATORIO"
        }


def test_catalogo_padrao_cobre_os_exames_da_clinica():
    nomes = _catalogo_v1()
    assert set(EXAMES) == set(nomes)
    assert {c: e[1] for c, e in EXAMES.items()} == nomes
    assert {e[0] for e in EXAMES.values()} <= set(EXAM_CATEGORY_LABELS)
    assert set(MODELOS) <= set(EXAMES)
    for linhas in MODELOS.values():
        assert len({li["nome"] for li in linhas}) == len(linhas)
        for li in linhas:
            for limites in [li, *li.get("por_sexo", {}).values()]:
                lo, hi = limites["valor_minimo"], limites["valor_maximo"]
                if lo and hi:
                    assert Decimal(lo) < Decimal(hi), li["nome"]


@pytest.fixture
def lab_user(db):
    return User.objects.create_user(
        email="lab.ref@test.gw",
        password="Lab@12345",
        first_name="Técnico",
        last_name="Referência",
        role=UserRole.LABORATORIO,
    )


@pytest.fixture
def catalogo(db):
    """Catálogo mínimo com os nomes originais."""
    servicos = {}
    for codigo in ("LAB-CREATININA", "LAB-BILIRRULINA-TOTAL", "LAB-VIH-TESTE-RAPIDO", "LAB-TSH"):
        servico = Servico.objects.create(
            codigo=codigo, nome=EXAMES[codigo][1], categoria="LABORATORIO", preco=Decimal("4000")
        )
        TipoExameLaboratorio.objects.create(
            codigo=f"EX-{codigo}", nome=servico.nome, categoria="GERAL", servico=servico
        )
        servicos[codigo] = servico
    return servicos


def _configurar(*args) -> str:
    saida = StringIO()
    call_command("configurar_laboratorio", *args, stdout=saida)
    return saida.getvalue()


def _paciente(user, sexo, documento):
    return PatientService.create(
        {
            "first_name": "Ref",
            "last_name": f"Sexo{sexo}",
            "birth_date": date(1990, 1, 1),
            "gender": sexo,
            "phone": f"+24595500{documento}",
            "document_number": documento,
            "document_type": "BI",
        },
        user=user,
    )


def _pedido_em_processamento(servico, paciente, user):
    """Pedido directo já pago e em processamento."""
    pedido = LaboratoryService.criar_exames_directos(paciente.pk, [servico.pk], user)[0]
    PedidoLaboratorial.objects.filter(pk=pedido.pk).update(
        estado=PedidoLaboratorialEstado.EM_PROCESSAMENTO, estado_faturacao="REGULARIZADO"
    )
    pedido.refresh_from_db()
    return pedido


@pytest.mark.django_db
class TestConfigurarLaboratorio:
    def test_simulacao_nao_grava(self, catalogo):
        assert "nada foi gravado" in _configurar()
        assert not ModeloParametrosExame.objects.exists()
        assert Servico.objects.get(codigo="LAB-BILIRRULINA-TOTAL").nome == "Bilirrulina Total"
        assert set(TipoExameLaboratorio.objects.values_list("categoria", flat=True)) == {"GERAL"}

    def test_grava_sem_tocar_em_precos_e_pode_repetir_se(self, catalogo):
        _configurar("--apply")
        servico = Servico.objects.get(codigo="LAB-BILIRRULINA-TOTAL")
        assert servico.nome == "Bilirrubina Total"
        assert servico.preco == Decimal("4000")
        tipo = TipoExameLaboratorio.objects.get(servico=servico)
        assert (tipo.nome, tipo.categoria) == ("Bilirrubina Total", "BIOQUIMICA")
        assert ModeloParametrosExame.objects.filter(nome_exame="Bilirrubina Total").exists()
        assert not ModeloParametrosExame.objects.filter(nome_exame="TSH").exists()

        # O que a clínica alterar depois fica como está.
        Servico.objects.filter(pk=servico.pk).update(nome="Bilirrubina T.")
        modelo = ModeloParametrosExame.objects.get(nome_exame="Creatinina")
        modelo.parametros = [{"nome": "Creatinina ajustada"}]
        modelo.save()
        _configurar("--apply")
        servico.refresh_from_db()
        modelo.refresh_from_db()
        assert servico.nome == "Bilirrubina T."
        assert modelo.parametros == [{"nome": "Creatinina ajustada"}]


@pytest.mark.django_db
class TestModeloPorSexo:
    def _modelo(self, api_client, lab_user, pedido):
        api_client.force_authenticate(user=lab_user)
        resposta = api_client.get(f"/api/v1/laboratory/results/template/?pedido={pedido.pk}")
        assert resposta.status_code == 200
        return resposta.data["data"]["parametros"]

    @pytest.mark.parametrize(
        ("sexo", "limites"), [("M", ("0.7", "1.4")), ("F", ("0.6", "1.1")), ("O", ("", ""))]
    )
    def test_limites_do_sexo_do_utente(
        self, api_client, catalogo, receptionist_user, lab_user, sexo, limites
    ):
        _configurar("--apply")
        paciente = _paciente(receptionist_user, sexo, "0101")
        pedido = _pedido_em_processamento(catalogo["LAB-CREATININA"], paciente, receptionist_user)
        linha = self._modelo(api_client, lab_user, pedido)[0]
        assert (linha["valor_minimo"], linha["valor_maximo"]) == limites
        assert linha["depende_do_sexo"] is True
        assert "por_sexo" not in linha

    def test_guardar_modelo_mantem_os_valores_do_outro_sexo(
        self, api_client, catalogo, receptionist_user, lab_user
    ):
        _configurar("--apply")
        paciente = _paciente(receptionist_user, "F", "0102")
        pedido = _pedido_em_processamento(catalogo["LAB-CREATININA"], paciente, receptionist_user)
        api_client.force_authenticate(user=lab_user)
        criado = api_client.post(
            "/api/v1/laboratory/results/",
            {
                "pedido_laboratorial": pedido.pk,
                "parametros": [
                    {
                        "nome": "Creatinina",
                        "valor": "1,05",
                        "unidade": "mg/dl",
                        "valor_minimo": "0.5",
                        "valor_maximo": "1.0",
                    }
                ],
            },
            format="json",
        )
        assert criado.status_code == 201, criado.data
        resultado = criado.data["data"]
        assert resultado["parametros"][0]["interpretacao"] == "ALTO"
        assert resultado["categoria"] == "BIOQUIMICA"
        assert resultado["categoria_label"] == "Bioquímica"

        guardado = api_client.post(f"/api/v1/laboratory/results/{resultado['id']}/save-template/")
        assert guardado.status_code == 200
        linha = ModeloParametrosExame.objects.get(nome_exame="Creatinina").parametros[0]
        assert linha["por_sexo"] == {
            "M": {"valor_minimo": "0.7", "valor_maximo": "1.4"},
            "F": {"valor_minimo": "0.5", "valor_maximo": "1.0"},
        }
        assert linha["valor_minimo"] == linha["valor_maximo"] == ""


@pytest.mark.django_db
def test_vih_positivo_nunca_fica_normal(api_client, catalogo, receptionist_user, lab_user):
    _configurar("--apply")
    servico = catalogo["LAB-VIH-TESTE-RAPIDO"]
    servico.refresh_from_db()
    pedido = _pedido_em_processamento(
        servico, _paciente(receptionist_user, "M", "0103"), receptionist_user
    )
    assert ExameLaboratorial.objects.get(pedido=pedido).categoria == "IMUNOLOGIA"
    api_client.force_authenticate(user=lab_user)
    criado = api_client.post(
        "/api/v1/laboratory/results/",
        {
            "pedido_laboratorial": pedido.pk,
            # O cliente não decide a classificação.
            "parametros": [
                {"nome": "VIH", "valor": "Positivo", "referencia": "Negativo", "interpretacao": "NORMAL"},
                {"nome": "Outro", "valor": "Positivo"},
            ],
        },
        format="json",
    )
    assert criado.status_code == 201, criado.data
    resultado = criado.data["data"]
    assert [p["interpretacao"] for p in resultado["parametros"]] == ["ALTERADO", "NAO_AVALIADO"]

    # Editar dá a mesma classificação que criar.
    editado = api_client.patch(
        f"/api/v1/laboratory/results/{resultado['id']}/",
        {"parametros": [{"nome": "VIH", "valor": "Não reagente", "referencia": "Negativo"}]},
        format="json",
    )
    assert editado.data["data"]["parametros"][0]["interpretacao"] == "NORMAL"
    assert editado.data["data"]["parametros"][0]["referencia"] == "Negativo"
