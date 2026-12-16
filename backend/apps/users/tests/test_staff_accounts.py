"""Gestão de contas da equipa por um não-administrador (grupo com users.create/users.edit)."""

import pytest
from django.contrib.auth import get_user_model
from rest_framework import status

from apps.authentication.models import UserRole
from apps.users.models import ModulePermission, UserGroup

User = get_user_model()

URL = "/api/v1/users/accounts/"
STRONG = "Clinica#Rx47"


def _make(email, role, **extra):
    return User.objects.create_user(
        email=email, password="Demo@2026!", first_name="T", last_name=role.title(), role=role, **extra
    )


@pytest.fixture
def staff_manager(receptionist_user, seed_rbac):
    group = UserGroup.objects.create(name="Gestão de contas da equipa")
    group.permissions.set(ModulePermission.objects.filter(codename__in=["users.create", "users.edit"]))
    group.members.add(receptionist_user)
    return receptionist_user


def _create_payload(email, role):
    return {
        "email": email,
        "first_name": "Nova",
        "last_name": "Conta",
        "role": role,
        "password": STRONG,
        "password_confirm": STRONG,
    }


@pytest.mark.django_db
class TestStaffAccountManager:
    @pytest.mark.parametrize("role", ["MEDICO", "ENFERMEIRO", "LABORATORIO", "RECECIONISTA"])
    def test_creates_operational_accounts(self, api_client, staff_manager, role):
        api_client.force_authenticate(user=staff_manager)
        r = api_client.post(URL, _create_payload(f"nova.{role.lower()}@test.gw", role), format="json")
        assert r.status_code == status.HTTP_201_CREATED, r.data
        assert User.objects.get(email=f"nova.{role.lower()}@test.gw").role == role

    @pytest.mark.parametrize("role", ["ADMINISTRADOR", "DIRECTOR", "FINANCEIRO"])
    def test_cannot_create_reserved_roles(self, api_client, staff_manager, role):
        api_client.force_authenticate(user=staff_manager)
        r = api_client.post(URL, _create_payload("x@test.gw", role), format="json")
        assert r.status_code == status.HTTP_400_BAD_REQUEST
        assert not User.objects.filter(email="x@test.gw").exists()

    def test_edits_doctor_but_cannot_promote(self, api_client, staff_manager):
        doctor = _make("med@test.gw", UserRole.MEDICO)
        api_client.force_authenticate(user=staff_manager)
        ok = api_client.patch(f"{URL}{doctor.pk}/", {"phone": "955000111", "role": "ENFERMEIRO"}, format="json")
        assert ok.status_code == status.HTTP_200_OK, ok.data
        doctor.refresh_from_db()
        assert doctor.phone == "955000111" and doctor.role == UserRole.ENFERMEIRO
        for role in ("ADMINISTRADOR", "DIRECTOR", "FINANCEIRO"):
            bad = api_client.patch(f"{URL}{doctor.pk}/", {"role": role}, format="json")
            assert bad.status_code == status.HTTP_400_BAD_REQUEST
        doctor.refresh_from_db()
        assert doctor.role == UserRole.ENFERMEIRO

    @pytest.mark.parametrize("role", [UserRole.ADMINISTRADOR, UserRole.DIRECTOR, UserRole.FINANCEIRO])
    def test_cannot_edit_or_reset_reserved_accounts(self, api_client, staff_manager, role):
        target = _make(f"{role.lower()}@test.gw", role)
        api_client.force_authenticate(user=staff_manager)
        assert api_client.patch(f"{URL}{target.pk}/", {"phone": "1"}, format="json").status_code == 403
        r = api_client.post(
            f"{URL}{target.pk}/reset-password/",
            {"new_password": STRONG, "new_password_confirm": STRONG},
            format="json",
        )
        assert r.status_code == 403
        target.refresh_from_db()
        assert target.check_password("Demo@2026!")

    def test_cannot_edit_own_account_here(self, api_client, staff_manager):
        api_client.force_authenticate(user=staff_manager)
        r = api_client.patch(f"{URL}{staff_manager.pk}/", {"role": "MEDICO"}, format="json")
        assert r.status_code == 403
        staff_manager.refresh_from_db()
        assert staff_manager.role == UserRole.RECECIONISTA

    def test_resets_nurse_password(self, api_client, staff_manager):
        nurse = _make("enf@test.gw", UserRole.ENFERMEIRO)
        api_client.force_authenticate(user=staff_manager)
        r = api_client.post(
            f"{URL}{nurse.pk}/reset-password/",
            {"new_password": STRONG, "new_password_confirm": STRONG},
            format="json",
        )
        assert r.status_code == status.HTTP_200_OK
        nurse.refresh_from_db()
        assert nurse.check_password(STRONG)

    def test_cannot_delete_or_manage_groups(self, api_client, staff_manager):
        doctor = _make("med2@test.gw", UserRole.MEDICO)
        api_client.force_authenticate(user=staff_manager)
        assert api_client.delete(f"{URL}{doctor.pk}/").status_code == 403
        assert api_client.post("/api/v1/users/groups/", {"name": "X"}, format="json").status_code == 403

    def test_delete_permission_only_covers_operational_accounts(self, api_client, staff_manager):
        group = UserGroup.objects.get(name="Gestão de contas da equipa")
        group.permissions.add(ModulePermission.objects.get(codename="users.delete"))
        api_client.force_authenticate(user=staff_manager)
        for role in (UserRole.MEDICO, UserRole.ENFERMEIRO, UserRole.LABORATORIO, UserRole.RECECIONISTA):
            target = _make(f"del.{role.lower()}@test.gw", role)
            assert api_client.delete(f"{URL}{target.pk}/").status_code == status.HTTP_200_OK
            target.refresh_from_db()
            assert target.deleted_at and not target.is_active
        _make("outro.admin@test.gw", UserRole.ADMINISTRADOR)  # não é o último administrador
        for role in (UserRole.ADMINISTRADOR, UserRole.DIRECTOR, UserRole.FINANCEIRO):
            target = _make(f"res.{role.lower()}@test.gw", role)
            assert api_client.delete(f"{URL}{target.pk}/").status_code == 403
            target.refresh_from_db()
            assert target.deleted_at is None and target.is_active
        assert api_client.delete(f"{URL}{staff_manager.pk}/").status_code == 400

    def test_plain_receptionist_still_cannot_create_or_edit(self, api_client, receptionist_user, seed_rbac):
        doctor = _make("med3@test.gw", UserRole.MEDICO)
        api_client.force_authenticate(user=receptionist_user)
        assert api_client.post(URL, _create_payload("y@test.gw", "MEDICO"), format="json").status_code == 403
        assert api_client.patch(f"{URL}{doctor.pk}/", {"phone": "1"}, format="json").status_code == 403

    def test_admin_still_assigns_any_role(self, api_client, admin_user, seed_rbac):
        api_client.force_authenticate(user=admin_user)
        r = api_client.post(URL, _create_payload("dir@test.gw", "DIRECTOR"), format="json")
        assert r.status_code == status.HTTP_201_CREATED
