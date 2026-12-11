"""Os ficheiros carregados só abrem com uma ligação assinada e dentro do prazo."""

import time

import pytest
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.signing import BadSignature

from apps.files.models import StoredFile
from apps.patients.models import Patient, PatientDocument
from apps.settings.models import PerfilClinica
from apps.settings.services.settings_service import SettingsService
from core.security.protected_media import LinkExpired, read_media_token, sign_media_name

PDF = b"%PDF-1.4 exame"


@pytest.fixture(autouse=True)
def media(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    return tmp_path


@pytest.fixture
def stored(db):
    return StoredFile.objects.create(name="Exame Maria.pdf", file=SimpleUploadedFile("Exame Maria.pdf", PDF))


def body(response):
    return b"".join(response.streaming_content)


def test_name_on_disk_is_random_and_hides_the_original(stored):
    assert stored.file.name.startswith("documents/")
    assert stored.file.name.endswith(".pdf")
    assert "Maria" not in stored.file.name
    assert len(stored.file.name.split("/")[1]) == 36


def test_signed_link_opens_the_file_with_its_original_name(client, stored):
    response = client.get(stored.file.url)
    assert response.status_code == 200
    assert body(response) == PDF
    assert response["Content-Type"] == "application/pdf"
    assert "inline" in response["Content-Disposition"]
    assert "Exame Maria.pdf" in response["Content-Disposition"]
    assert "private" in response["Cache-Control"]
    assert response["X-Content-Type-Options"] == "nosniff"


def test_old_public_address_and_altered_links_do_not_work(client, stored):
    assert client.get(f"/media/{stored.file.name}").status_code == 404
    assert client.get(f"/api/v1/files/{stored.file.name.split('/')[1]}/").status_code == 404
    url = stored.file.url
    for altered in ("X" + url.split("/")[4][1:], url.split("/")[4][:-1] + "!", "a:b", "x"):
        assert client.get(f"/api/v1/files/{altered}/").status_code == 404


def test_link_expires(client, stored):
    old = sign_media_name(stored.file.name, now=time.time() - 2 * 3600)
    response = client.get(f"/api/v1/files/{old}/")
    assert response.status_code == 410
    assert "expirou" in response.content.decode()


def test_link_lasts_between_60_and_75_minutes():
    start = 1_000_000_000
    token = sign_media_name("documents/a.pdf", now=start)
    assert read_media_token(token, now=start + 3600) == "documents/a.pdf"
    with pytest.raises(LinkExpired):
        read_media_token(token, now=start + 4501)
    with pytest.raises(BadSignature):
        read_media_token(token[:-2])


def test_link_cannot_reach_outside_the_upload_folder(client, db):
    for name in ("../../etc/passwd", "/etc/passwd", "documents/missing.pdf", "documents"):
        assert client.get(f"/api/v1/files/{sign_media_name(name)}/").status_code == 404


def test_html_is_downloaded_and_never_opened(client, db):
    stored = StoredFile.objects.create(name="x.html", file=ContentFile(b"<script>1</script>", "x.html"))
    response = client.get(stored.file.url)
    assert response["Content-Type"] == "application/octet-stream"
    assert response["Content-Disposition"].startswith("attachment")


def test_only_reading_is_allowed(client, stored):
    assert client.post(stored.file.url).status_code == 405
    assert client.delete(stored.file.url).status_code == 405
    assert default_storage.exists(stored.file.name)


def test_clinic_logo_is_cached_by_name_and_the_link_works(client, db):
    profile, _ = PerfilClinica.objects.get_or_create(pk=1, defaults={"nome": "SauVida"})
    profile.logotipo.save("logo.png", ContentFile(b"png"))
    for _ in range(2):  # a segunda leitura vem da cache
        url = SettingsService.get_clinic_profile()["logotipo"]
        response = client.get(url)
        assert response.status_code == 200
        assert response["Content-Type"] == "image/png"
        assert body(response) == b"png"
    from apps.settings.services.cache_service import SettingsCacheService

    assert SettingsCacheService.get_clinic()["logotipo"] == profile.logotipo.name


@pytest.fixture
def patient(db, admin_user):
    return Patient.objects.create(
        first_name="Maria", last_name="Teste", birth_date="1990-01-01", gender="F", phone="955000001"
    )


@pytest.mark.parametrize("kind", ["documents", "photos"])
def test_nothing_can_be_uploaded_to_a_patient(api_client, admin_user, patient, kind):
    api_client.force_authenticate(user=admin_user)
    file = SimpleUploadedFile("bi.pdf", PDF, content_type="application/pdf")
    response = api_client.post(
        f"/api/v1/patients/{patient.pk}/{kind}/",
        {"document_type": "BI", "title": "Doc", "file": file},
        format="multipart",
    )
    assert response.status_code == 405
    assert StoredFile.objects.count() == 0


def test_nothing_can_be_attached_to_a_lab_result(api_client, admin_user):
    api_client.force_authenticate(user=admin_user)
    file = SimpleUploadedFile("r.pdf", PDF, content_type="application/pdf")
    response = api_client.post("/api/v1/laboratory/results/1/attachments/", {"file": file}, format="multipart")
    assert response.status_code == 404
    assert StoredFile.objects.count() == 0


def test_reception_never_receives_the_link_of_a_clinical_exam(api_client, receptionist_user, patient, stored):
    PatientDocument.objects.create(
        patient=patient, stored_file=stored, document_type="EXAME_EXTERNO", title="Exame"
    )
    api_client.force_authenticate(user=receptionist_user)
    response = api_client.get(f"/api/v1/patients/{patient.pk}/documents/")
    assert response.status_code == 200
    assert "/files/" not in str(response.data)


def test_staff_photo_link_opens(api_client, client, admin_user):
    admin_user.photo.save("eu.png", ContentFile(b"png"))
    api_client.force_authenticate(user=admin_user)
    link = api_client.get("/api/v1/users/profile/").data["data"]["photo_url"]
    assert body(client.get(link.replace("http://testserver", ""))) == b"png"
