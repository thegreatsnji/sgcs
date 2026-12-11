"""Acesso protegido aos ficheiros carregados (documentos, fotografias, assinatura).

Os ficheiros não são servidos directamente pelo nginx. `ficheiro.url` devolve uma
ligação assinada e com prazo, que só chega ao browser dentro de uma resposta da API
que já verificou a sessão e as permissões. Assim `<a href>` e `<img src>` funcionam
sem enviar o token JWT, e um endereço copiado deixa de abrir pouco tempo depois.

Nunca guardar `ficheiro.url` em cache ou na base de dados: guardar `ficheiro.name`.
"""

import os
import re
import time
import uuid

from django.core.files.storage import FileSystemStorage
from django.core.signing import BadSignature, Signer
from django.urls import reverse

_SALT = "sgcs.protected-media"

# A ligação vale entre 60 e 75 minutos. O prazo é arredondado para que o endereço
# se mantenha igual durante 15 minutos e as fotografias não voltem a carregar
# sempre que a página actualiza os dados.
LINK_SECONDS = 60 * 60
LINK_STEP_SECONDS = 15 * 60


class LinkExpired(Exception):
    """A ligação foi emitida pelo sistema, mas já passou do prazo."""


def sign_media_name(name: str, *, now: float | None = None) -> str:
    limit = int((time.time() if now is None else now) + LINK_SECONDS)
    expires = (limit // LINK_STEP_SECONDS + 1) * LINK_STEP_SECONDS
    return Signer(salt=_SALT).sign_object([name, expires])


def read_media_token(token: str, *, now: float | None = None) -> str:
    """Devolve o nome do ficheiro; BadSignature se for inválida, LinkExpired se passou do prazo."""
    try:
        name, expires = Signer(salt=_SALT).unsign_object(token)
    except BadSignature:
        raise
    except Exception as exc:
        raise BadSignature("Ligação inválida.") from exc
    if (time.time() if now is None else now) >= expires:
        raise LinkExpired
    return name


class ProtectedMediaStorage(FileSystemStorage):
    """Guarda com nome aleatório e devolve ligações assinadas."""

    def generate_filename(self, filename):
        directory, original = os.path.split(str(filename).replace("\\", "/"))
        extension = re.sub(r"[^a-z0-9]", "", os.path.splitext(original)[1].lower())[:10]
        extension = f".{extension}" if extension else ""
        return super().generate_filename(os.path.join(directory, f"{uuid.uuid4().hex}{extension}"))

    def url(self, name):
        return reverse("files:serve", args=[sign_media_name(name)])
