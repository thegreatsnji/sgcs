"""Views do módulo Ficheiros e Documentos."""

import os

from django.core.exceptions import SuspiciousFileOperation
from django.core.files.storage import default_storage
from django.core.signing import BadSignature
from django.http import FileResponse, HttpResponse
from django.views.decorators.http import require_safe

from apps.files.models import StoredFile
from core.security.protected_media import LinkExpired, read_media_token

# Só estes tipos abrem no browser. O resto é descarregado, para que um ficheiro com
# HTML ou scripts nunca corra dentro do endereço da clínica.
INLINE_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".pdf": "application/pdf",
}


def _message(text: str, status: int) -> HttpResponse:
    response = HttpResponse(text, status=status, content_type="text/plain; charset=utf-8")
    response["Cache-Control"] = "no-store"
    return response


# View simples do Django (não DRF): a assinatura é a autorização, e o limite de pedidos
# anónimos do DRF bloquearia listas com muitas fotografias.
@require_safe
def serve_file(request, token: str):
    try:
        name = read_media_token(token)
    except LinkExpired:
        return _message(
            "Esta ligação expirou. Volte à página do sistema, actualize-a e abra o ficheiro de novo.",
            410,
        )
    except BadSignature:
        return _message("Ficheiro não encontrado.", 404)

    try:
        handle = default_storage.open(name, "rb")
    except (OSError, SuspiciousFileOperation):
        return _message("Ficheiro não encontrado.", 404)

    original = StoredFile.objects.filter(file=name).values_list("name", flat=True).first()
    inline_type = INLINE_TYPES.get(os.path.splitext(name)[1].lower())
    response = FileResponse(
        handle,
        as_attachment=inline_type is None,
        filename=original or os.path.basename(name),
        content_type=inline_type or "application/octet-stream",
    )
    # Fica só no browser de quem abriu, e por pouco tempo.
    response["Cache-Control"] = "private, max-age=900"
    response["X-Content-Type-Options"] = "nosniff"
    return response
