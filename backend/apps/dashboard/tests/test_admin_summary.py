"""Painel do administrador: contas eliminadas fora das contagens e sete dias sempre presentes."""

import pytest
from django.contrib.auth import get_user_model

from apps.audit_logs.models import AuditAction, AuditLog
from apps.authentication.models import UserRole
from apps.dashboard.services import DashboardService


@pytest.mark.django_db
def test_resumo_admin():
    User = get_user_model()
    ana = User.objects.create_user(email="ana@test.gw", password="Demo@2026!", role=UserRole.MEDICO)
    saiu = User.objects.create_user(email="saiu@test.gw", password="Demo@2026!", role=UserRole.MEDICO)
    saiu.soft_delete()
    for _ in range(3):
        AuditLog.objects.create(user=ana, action=AuditAction.LOGIN, description="x")

    resumo = DashboardService._compute_admin_summary()
    assert resumo["cards"]["total_users"] == 1
    assert resumo["cards"]["inactive_users"] == 0
    assert resumo["cards"]["users_today"] == 1
    assert [d["count"] for d in resumo["logins_by_day"]] == [0, 0, 0, 0, 0, 0, 3]
