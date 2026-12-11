from django.contrib.postgres.operations import UnaccentExtension
from django.db import migrations


class Migration(migrations.Migration):
    """Extensão PostgreSQL para pesquisar nomes sem distinguir acentos. Não altera dados."""

    dependencies = [
        ("patients", "0002_sprint21_fase2_historical_import"),
    ]

    operations = [UnaccentExtension()]
