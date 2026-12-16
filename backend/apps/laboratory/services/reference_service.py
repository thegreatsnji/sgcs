"""Interpretação de um valor face à referência do laboratório.

Regra de segurança: só se diz «Normal» quando o valor foi mesmo comparado com uma
referência. Sem referência, ou com um valor que não se sabe comparar (ex.:
«Indeterminado»), o resultado fica «Não avaliado» — nunca «Normal».

A mesma lógica existe no frontend (utils/labReference.ts) para a pré-visualização;
o valor guardado é sempre o calculado aqui.
"""

import re
import unicodedata
from decimal import Decimal, InvalidOperation

from apps.laboratory.constants import InterpretacaoParametro

_NUMERO = re.compile(r"^(<=|>=|<|>|≤|≥)?\s*([+-]?\d+(?:[.,]\d+)?)$")

NEGATIVOS = {
    "negativo", "negativa", "neg", "nao reagente", "nao reactivo", "nao reativo",
    "ausente", "ausentes", "ausencia", "nao detectado", "nao detetado",
}
POSITIVOS = {
    "positivo", "positiva", "pos", "reagente", "reactivo", "reativo",
    "presente", "presentes", "detectado", "detetado",
}


def _normalizar(texto) -> str:
    sem_acentos = unicodedata.normalize("NFD", str(texto or "").strip().lower())
    return " ".join("".join(c for c in sem_acentos if not unicodedata.combining(c)).split())


def _grupo(texto: str) -> str:
    """Sinónimos (não reagente = negativo). «+», «++» contam como positivo."""
    if texto in NEGATIVOS:
        return "negativo"
    if texto in POSITIVOS or re.fullmatch(r"\++", texto):
        return "positivo"
    return texto


def _numero(texto) -> tuple[str, Decimal] | None:
    correspondencia = _NUMERO.match(str(texto or "").strip())
    if not correspondencia:
        return None
    try:
        return (
            (correspondencia.group(1) or "").replace("≤", "<").replace("≥", ">")[:1],
            Decimal(correspondencia.group(2).replace(",", ".")),
        )
    except InvalidOperation:  # pragma: no cover - a expressão regular já garante o formato
        return None


def interpretar(valor, minimo="", maximo="", referencia="") -> str:
    """Compara o valor com o intervalo (um ou dois limites) ou com a referência em texto."""
    nao_avaliado = InterpretacaoParametro.NAO_AVALIADO
    texto = _normalizar(valor)
    if not texto:
        return nao_avaliado

    minimo, maximo = str(minimo or "").strip(), str(maximo or "").strip()
    if minimo or maximo:
        lido = _numero(valor)
        lo = _numero(minimo) if minimo else None
        hi = _numero(maximo) if maximo else None
        # Um limite que não se consegue ler, ou invertido, não serve para avaliar.
        if lido is None or (minimo and lo is None) or (maximo and hi is None):
            return nao_avaliado
        sinal, v = lido
        lo = lo[1] if lo else None
        hi = hi[1] if hi else None
        if lo is not None and hi is not None and lo > hi:
            return nao_avaliado
        if sinal == "<":  # abaixo do que o aparelho mede
            if lo is not None:
                return InterpretacaoParametro.BAIXO if v <= lo else nao_avaliado
            return InterpretacaoParametro.NORMAL if v <= hi else nao_avaliado
        if sinal == ">":
            if hi is not None:
                return InterpretacaoParametro.ALTO if v >= hi else nao_avaliado
            return InterpretacaoParametro.NORMAL if v >= lo else nao_avaliado
        if lo is not None and v < lo:
            return InterpretacaoParametro.BAIXO
        if hi is not None and v > hi:
            return InterpretacaoParametro.ALTO
        return InterpretacaoParametro.NORMAL

    esperado = _grupo(_normalizar(referencia))
    if not esperado:
        return nao_avaliado
    obtido = _grupo(texto)
    if obtido == esperado:
        return InterpretacaoParametro.NORMAL
    if {obtido, esperado} == {"negativo", "positivo"}:
        return InterpretacaoParametro.ALTERADO
    return nao_avaliado
