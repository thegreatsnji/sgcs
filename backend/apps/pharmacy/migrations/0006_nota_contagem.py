"""A nota dos itens base passa a indicar o botão «Contagem». Notas editadas à mão ficam como estão."""

from django.db import migrations

ANTIGA = "Ficha da enfermagem — registar «Entrada» com a quantidade contada."
NOVA = "Ficha da enfermagem — usar «Contagem» para registar a quantidade contada."


def _trocar(apps, de, para):
    apps.get_model("pharmacy", "MedicamentoUrgencia").objects.filter(observacoes=de).update(observacoes=para)


def aplicar(apps, schema_editor):
    _trocar(apps, ANTIGA, NOVA)


def reverter(apps, schema_editor):
    _trocar(apps, NOVA, ANTIGA)


class Migration(migrations.Migration):
    dependencies = [("pharmacy", "0005_itens_base_stock_urgencia")]
    operations = [migrations.RunPython(aplicar, reverter)]
