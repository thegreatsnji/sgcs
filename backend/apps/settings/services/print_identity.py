"""Identificação da clínica nos documentos impressos."""

from apps.settings.services.settings_service import SettingsService


def identidade_clinica() -> dict[str, str]:
    perfil = SettingsService.get_clinic_profile()
    return {
        "nome": perfil.get("nome") or "Clínica SauVida",
        "nif": perfil.get("nif") or "",
        "morada": ", ".join(v for v in (perfil.get("morada"), perfil.get("cidade")) if v),
        "telefone": " / ".join(
            dict.fromkeys(v for v in (perfil.get("telefone"), perfil.get("telemovel")) if v)
        ),
        "email": perfil.get("email") or "",
    }
