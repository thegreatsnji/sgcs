"""Validadores do módulo de utilizadores."""

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError

from apps.users.services.rbac_service import STAFF_MANAGEABLE_ROLES, RBACService

User = get_user_model()


def validate_role_assignment(actor, role: str) -> None:
    # Administrador ou quem tem users.admin pode atribuir qualquer perfil.
    if RBACService.is_full_user_admin(actor):
        return
    if role not in STAFF_MANAGEABLE_ROLES:
        raise ValidationError(
            "Só pode atribuir os perfis Médico, Enfermeiro, Laboratório ou Recepcionista."
        )


def validate_password_change(user, old_password: str, new_password: str) -> None:
    if not user.check_password(old_password):
        raise ValidationError("Palavra-passe atual incorreta.")
    if old_password == new_password:
        raise ValidationError("A nova palavra-passe deve ser diferente da atual.")
