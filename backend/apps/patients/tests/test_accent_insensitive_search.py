"""Pesquisa e deteção de duplicados sem distinguir acentos."""

from datetime import date

import pytest

from apps.billing.filters import FaturaFilter
from apps.billing.models import Fatura
from apps.laboratory.filters import PedidoLaboratorialFilter
from apps.laboratory.models import PedidoLaboratorial
from apps.patients.models import Patient
from apps.patients.services.duplicate_service import DuplicateService
from apps.patients.services.patient_service import PatientService


def _create(user, first_name, last_name, document):
    return PatientService.create(
        {
            "first_name": first_name,
            "last_name": last_name,
            "birth_date": date(1990, 3, 15),
            "gender": "M",
            "phone": "+245955111222",
            "document_number": document,
            "document_type": "BI",
        },
        user=user,
        emergency_contacts=[
            {
                "name": "Contacto",
                "phone": "+245955333444",
                "relationship": "CONJUGE",
                "is_primary": True,
            }
        ],
    )


@pytest.fixture
def jose(receptionist_user):
    return _create(receptionist_user, "José", "Baldé", "ACC001")


@pytest.mark.django_db
class TestAccentInsensitiveSearch:
    @pytest.mark.parametrize(
        "term", ["José", "Jose", "jose", "JOSÉ", "Balde", "baldé", "jose balde", "Josè"]
    )
    def test_finds_patient(self, api_client, receptionist_user, jose, term):
        api_client.force_authenticate(user=receptionist_user)
        response = api_client.get("/api/v1/patients/", {"search": term})
        assert [p["id"] for p in response.data["data"]["results"]] == [jose.pk]

    def test_accented_term_finds_unaccented_name(self, api_client, receptionist_user):
        patient = _create(receptionist_user, "Jose", "Goncalves", "ACC002")
        api_client.force_authenticate(user=receptionist_user)
        response = api_client.get("/api/v1/patients/", {"search": "José Gonçalves"})
        assert [p["id"] for p in response.data["data"]["results"]] == [patient.pk]

    @pytest.mark.parametrize("term", ["Joana", "%", "_"])
    def test_does_not_match_unrelated_terms(self, api_client, receptionist_user, jose, term):
        api_client.force_authenticate(user=receptionist_user)
        response = api_client.get("/api/v1/patients/", {"search": term})
        assert response.data["data"]["count"] == 0

    def test_other_fields_still_searchable(self, api_client, receptionist_user, jose):
        api_client.force_authenticate(user=receptionist_user)
        for term in (jose.patient_number, "ACC001", "955111222"):
            response = api_client.get("/api/v1/patients/", {"search": term})
            assert response.data["data"]["count"] == 1, term

    @pytest.mark.parametrize(
        ("filterset", "param", "model"),
        [
            (FaturaFilter, "search", Fatura),
            (PedidoLaboratorialFilter, "q", PedidoLaboratorial),
        ],
    )
    def test_billing_and_lab_filters_ignore_accents(self, filterset, param, model):
        query = filterset({param: "jose"}, queryset=model.objects.all()).qs
        assert list(query) == []
        assert "UNACCENT" in str(query.query).upper()


@pytest.mark.django_db
class TestAccentInsensitiveDuplicates:
    def test_warns_when_only_accents_differ(self, jose):
        matches = DuplicateService.find_potential_duplicates("Jose", "Balde", date(1990, 3, 15))
        assert [m["id"] for m in matches] == [jose.pk]
        assert matches[0]["similarity_score"] == 0.9

    def test_different_person_is_not_flagged(self, jose):
        assert Patient.objects.count() == 1
        assert DuplicateService.find_potential_duplicates("Ana", "Costa", date(1985, 1, 1)) == []
