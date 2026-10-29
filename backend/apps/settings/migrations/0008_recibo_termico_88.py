# Impressora de recibos SauVida: papel térmico de 88 mm (resultados de laboratório continuam em A4)

from django.db import migrations, models


def usar_recibo_termico_88(apps, schema_editor):
    Config = apps.get_model("clinic_settings", "ConfiguracaoFaturacao")
    Config.objects.all().update(formato_recibo="TERMICO_88")


class Migration(migrations.Migration):

    dependencies = [
        ("clinic_settings", "0007_ministerio_recibo_default_true"),
    ]

    operations = [
        migrations.AlterField(
            model_name="configuracaofaturacao",
            name="formato_recibo",
            field=models.CharField(
                choices=[
                    ("A4", "A4"),
                    ("A5", "A5"),
                    ("TERMICO_80", "Térmico 80 mm"),
                    ("TERMICO_88", "Térmico 88 mm"),
                ],
                default="TERMICO_88",
                max_length=20,
                verbose_name="Formato do recibo",
            ),
        ),
        migrations.RunPython(usar_recibo_termico_88, migrations.RunPython.noop),
    ]
