"""Dados para imprimir a prescrição e a alta entregues ao utente."""

from apps.appointments.models import Seguimento
from apps.doctors.constants import PrescricaoEstado
from apps.doctors.models import AltaMedica, Prescricao
from apps.settings.models import MedicoPerfil
from apps.settings.services.print_identity import identidade_clinica

ESTADOS_IMPRIMIVEIS = (PrescricaoEstado.ACTIVA, PrescricaoEstado.APROVADA, PrescricaoEstado.CONCLUIDA)


def _medico(user) -> dict[str, str]:
    perfil = MedicoPerfil.objects.select_related("especialidade").filter(utilizador=user).first()
    return {
        "nome": user.get_full_name() or user.email,
        "especialidade": perfil.especialidade.nome if perfil and perfil.especialidade else "",
        "numero_profissional": perfil.numero_profissional if perfil else "",
    }


def _base(documento) -> dict:
    paciente = documento.paciente
    return {
        "clinica": identidade_clinica(),
        "paciente": {
            "nome": paciente.full_name,
            "numero_processo": paciente.patient_number,
            "idade": paciente.age,
            "sexo": paciente.get_gender_display(),
        },
        "medico": _medico(documento.medico),
        "consulta_numero": documento.consulta.appointment_number,
    }


def _medicamentos(prescricoes) -> list[dict[str, str]]:
    campos = ("nome", "dosagem", "forma_farmaceutica", "via", "frequencia", "duracao", "posologia", "observacoes")
    return [{c: getattr(m, c) for c in campos} for p in prescricoes for m in p.medicamentos.all()]


def dados_prescricao(prescricao: Prescricao) -> dict:
    if prescricao.estado not in ESTADOS_IMPRIMIVEIS:
        raise ValueError("Aprove a prescrição antes de a imprimir.")
    medicamentos = _medicamentos([prescricao])
    if not medicamentos:
        raise ValueError("Esta prescrição não tem medicamentos.")
    return {
        **_base(prescricao),
        "data": prescricao.created_at.isoformat(),
        "alergias": list(prescricao.paciente.allergies.filter(is_active=True).values_list("allergen", flat=True)),
        "medicamentos": medicamentos,
        "observacoes": prescricao.observacoes,
    }


def dados_alta(alta: AltaMedica) -> dict:
    consulta = alta.consulta
    prescricoes = consulta.prescricoes_medicas.filter(estado__in=ESTADOS_IMPRIMIVEIS).order_by("created_at")
    retorno = Seguimento.objects.filter(consulta=consulta).first()
    return {
        **_base(alta),
        "data": alta.updated_at.isoformat(),
        "data_consulta": (consulta.started_at or consulta.scheduled_at).isoformat(),
        "diagnosticos": [str(d) for d in consulta.diagnosticos.all()]
        or ([consulta.diagnosis] if consulta.diagnosis else []),
        "medicamentos": _medicamentos(prescricoes.prefetch_related("medicamentos")),
        "data_retorno": retorno.data_retorno.isoformat() if retorno else None,
        **{
            c: getattr(alta, c)
            for c in ("condicao", "motivo", "recomendacoes", "medicacao", "seguimento", "restricoes")
        },
    }
