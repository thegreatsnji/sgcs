# A impressora de recibos da SauVida é uma POS-80 (rolo de 80 mm, ~72 mm imprimíveis),
# não 88 mm como assumido em 0008.

from django.db import migrations, models


def usar_recibo_termico_80(apps, schema_editor):
    Config = apps.get_model("clinic_settings", "ConfiguracaoFaturacao")
    Config.objects.filter(formato_recibo="TERMICO_88").update(formato_recibo="TERMICO_80")


def voltar_termico_88(apps, schema_editor):
    Config = apps.get_model("clinic_settings", "ConfiguracaoFaturacao")
    Config.objects.filter(formato_recibo="TERMICO_80").update(formato_recibo="TERMICO_88")


class Migration(migrations.Migration):

    dependencies = [
        ("clinic_settings", "0008_recibo_termico_88"),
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
                default="TERMICO_80",
                max_length=20,
                verbose_name="Formato do recibo",
            ),
        ),
        migrations.RunPython(usar_recibo_termico_80, voltar_termico_88),
    ]
