"""URLs do módulo Ficheiros e Documentos."""

from django.urls import path

from apps.files.views import serve_file

app_name = "files"

urlpatterns = [
    path("<str:token>/", serve_file, name="serve"),
]
