"""Testes do módulo de utilizadores."""

import pytest
from django.contrib.auth import get_user_model
from rest_framework import status

from apps.authentication.models import UserRole

User = get_user_model()


@pytest.mark.django_db
class TestUserCRUD:
    def test_admin_can_list_users(self, api_client, admin_user):
        api_client.force_authenticate(user=admin_user)
        response = api_client.get("/api/v1/users/accounts/")
        assert response.status_code == status.HTTP_200_OK
        assert response.data["success"] is True

    def test_admin_can_create_user(self, api_client, admin_user):
        api_client.force_authenticate(user=admin_user)
        payload = {
            "email": "novo@test.gw",
            "first_name": "Novo",
            "last_name": "Utilizador",
            "role": UserRole.RECECIONISTA,
            "password": "Novo@1234",
            "password_confirm": "Novo@1234",
        }
        response = api_client.post("/api/v1/users/accounts/", payload, format="json")
        assert response.status_code == status.HTTP_201_CREATED
        assert User.objects.filter(email="novo@test.gw").exists()

    def test_cannot_delete_last_admin(self, api_client, admin_user):
        api_client.force_authenticate(user=admin_user)
        response = api_client.delete(f"/api/v1/users/accounts/{admin_user.pk}/")
        assert response.status_code == status.HTTP_400_BAD_REQUEST

    def test_soft_delete_user(self, api_client, admin_user, receptionist_user):
        api_client.force_authenticate(user=admin_user)
        response = api_client.delete(f"/api/v1/users/accounts/{receptionist_user.pk}/")
        assert response.status_code == status.HTTP_200_OK
        receptionist_user.refresh_from_db()
        assert receptionist_user.deleted_at is not None


@pytest.mark.django_db
class TestRBAC:
    def test_receptionist_can_list_users(self, api_client, receptionist_user, seed_rbac):
        api_client.force_authenticate(user=receptionist_user)
        response = api_client.get("/api/v1/users/accounts/")
        assert response.status_code == status.HTTP_200_OK

    def test_receptionist_cannot_create_users(self, api_client, receptionist_user, seed_rbac):
        api_client.force_authenticate(user=receptionist_user)
        payload = {
            "email": "novo@test.gw",
            "first_name": "Novo",
            "last_name": "Utilizador",
            "role": UserRole.MEDICO,
            "password": "Novo@1234",
            "password_confirm": "Novo@1234",
        }
        response = api_client.post("/api/v1/users/accounts/", payload, format="json")
        assert response.status_code == status.HTTP_403_FORBIDDEN

    def test_receptionist_can_activate_doctor(
        self, api_client, receptionist_user, seed_rbac, db
    ):
        doctor = User.objects.create_user(
            email="med.toggle@test.gw",
            password="Med@12345",
            first_name="Med",
            last_name="Test",
            role=UserRole.MEDICO,
            is_active=False,
        )
        api_client.force_authenticate(user=receptionist_user)
        response = api_client.post(f"/api/v1/users/accounts/{doctor.pk}/activate/")
        assert response.status_code == status.HTTP_200_OK
        doctor.refresh_from_db()
        assert doctor.is_active is True

    def test_deactivated_doctor_cannot_login_or_use_session(
        self, api_client, receptionist_user, seed_rbac, db
    ):
        doctor = User.objects.create_user(
            email="med.off@test.gw",
            password="Med@12345",
            first_name="Med",
            last_name="Off",
            role=UserRole.MEDICO,
        )
        login = api_client.post(
            "/api/v1/auth/login/",
            {"email": doctor.email, "password": "Med@12345"},
            format="json",
        )
        assert login.status_code == status.HTTP_200_OK
        access = login.data["access"]

        api_client.force_authenticate(user=receptionist_user)
        response = api_client.post(f"/api/v1/users/accounts/{doctor.pk}/deactivate/")
        assert response.status_code == status.HTTP_200_OK
        api_client.force_authenticate(user=None)

        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        assert api_client.get("/api/v1/auth/me/").status_code == status.HTTP_401_UNAUTHORIZED
        api_client.credentials()

        blocked = api_client.post(
            "/api/v1/auth/login/",
            {"email": doctor.email, "password": "Med@12345"},
            format="json",
        )
        assert blocked.status_code == status.HTTP_401_UNAUTHORIZED
        assert "desactivada" in blocked.data["detail"]

        wrong = api_client.post(
            "/api/v1/auth/login/",
            {"email": doctor.email, "password": "errada"},
            format="json",
        )
        assert wrong.status_code == status.HTTP_401_UNAUTHORIZED
        assert "desactivada" not in wrong.data["detail"]

    def test_admin_deletes_user_and_reception_cannot_restore(
        self, api_client, admin_user, receptionist_user, seed_rbac, db
    ):
        doctor = User.objects.create_user(
            email="med.del@test.gw",
            password="Demo@2026!",
            first_name="Med",
            last_name="Apagar",
            role=UserRole.MEDICO,
        )
        api_client.force_authenticate(user=admin_user)
        assert api_client.delete(f"/api/v1/users/accounts/{doctor.pk}/").status_code == 200
        listed = api_client.get("/api/v1/users/accounts/", {"search": "med.del"})
        assert all(row["id"] != doctor.pk for row in listed.data["data"]["results"])

        api_client.force_authenticate(user=receptionist_user)
        restore = api_client.post(f"/api/v1/users/accounts/{doctor.pk}/activate/")
        assert restore.status_code == status.HTTP_404_NOT_FOUND
        doctor.refresh_from_db()
        assert doctor.deleted_at is not None
        assert doctor.is_active is False

    def test_admin_resets_password_reception_cannot(
        self, api_client, admin_user, receptionist_user, seed_rbac, db
    ):
        doctor = User.objects.create_user(
            email="med.reset@test.gw",
            password="Demo@2026!",
            first_name="Med",
            last_name="Repor",
            role=UserRole.MEDICO,
        )
        payload = {"new_password": "Clinica#Rx47", "new_password_confirm": "Clinica#Rx47"}
        url = f"/api/v1/users/accounts/{doctor.pk}/reset-password/"

        api_client.force_authenticate(user=receptionist_user)
        assert api_client.post(url, payload, format="json").status_code == status.HTTP_403_FORBIDDEN

        api_client.force_authenticate(user=admin_user)
        weak = api_client.post(
            url, {"new_password": "12345678", "new_password_confirm": "12345678"}, format="json"
        )
        assert weak.status_code == status.HTTP_400_BAD_REQUEST
        assert api_client.post(url, payload, format="json").status_code == status.HTTP_200_OK
        doctor.refresh_from_db()
        assert doctor.check_password("Clinica#Rx47")

    def test_doctor_changes_own_password(self, api_client, seed_rbac, db):
        doctor = User.objects.create_user(
            email="med.pw@test.gw",
            password="Demo@2026!",
            first_name="Med",
            last_name="Senha",
            role=UserRole.MEDICO,
        )
        api_client.force_authenticate(user=doctor)
        wrong = api_client.post(
            "/api/v1/users/profile/password/",
            {
                "old_password": "errada",
                "new_password": "Sauvida#Kx92",
                "new_password_confirm": "Sauvida#Kx92",
            },
            format="json",
        )
        assert wrong.status_code == status.HTTP_400_BAD_REQUEST
        assert wrong.data["non_field_errors"] == ["Palavra-passe atual incorreta."]

        ok = api_client.post(
            "/api/v1/users/profile/password/",
            {
                "old_password": "Demo@2026!",
                "new_password": "Sauvida#Kx92",
                "new_password_confirm": "Sauvida#Kx92",
            },
            format="json",
        )
        assert ok.status_code == status.HTTP_200_OK
        doctor.refresh_from_db()
        assert doctor.check_password("Sauvida#Kx92")
        assert not doctor.check_password("Demo@2026!")

    def test_receptionist_cannot_activate_director(
        self, api_client, receptionist_user, seed_rbac, db
    ):
        director = User.objects.create_user(
            email="dir.toggle@test.gw",
            password="Dir@12345",
            first_name="Dir",
            last_name="Test",
            role=UserRole.DIRECTOR,
            is_active=False,
        )
        api_client.force_authenticate(user=receptionist_user)
        response = api_client.post(f"/api/v1/users/accounts/{director.pk}/activate/")
        assert response.status_code == status.HTTP_403_FORBIDDEN


@pytest.mark.django_db
class TestProfile:
    def test_user_can_view_profile(self, api_client, admin_user):
        api_client.force_authenticate(user=admin_user)
        response = api_client.get("/api/v1/users/profile/")
        assert response.status_code == status.HTTP_200_OK
        assert response.data["data"]["email"] == admin_user.email
