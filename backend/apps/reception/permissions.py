"""Permissões do módulo de receção."""

from apps.users.permissions import HasModulePermission

RECEPTION_PERMISSION_MAP = {
    "check_in": "reception.create",
    # Enfermagem (só reception.create) vê a lista e retira quem se foi embora; só a Receção envia.
    "triage_waiting": "reception.create",
    "send_to_triage": "reception.edit",
    "remove_triage_waiting": "reception.create",
    "queue": "reception.view",
    "update_queue": "reception.edit",
    "assign_to_doctor": "reception.edit",
    "doctor_assignment_options": "reception.view",
    "history": "reception.view",
    "create_referral": "reception.edit",
    "mark_lab_order_billed": "reception.edit",
    "lab_walk_in": "reception.edit",
    "cancel_imaging_order": "reception.edit",
}


class ReceptionPermissionMixin:
    permission_map = RECEPTION_PERMISSION_MAP
    default_permission = "reception.view"

    def get_permissions(self):
        return [HasModulePermission()]

    @property
    def required_permission(self) -> str:
        return self.permission_map.get(self.action, self.default_permission)
