"""Carrega secções, nomes corrigidos e modelos de parâmetros do laboratório.

Sem --apply só mostra o que faria. Pode repetir-se: nunca altera preços, nunca substitui um
modelo já existente (pode ter sido ajustado pelo laboratório) e só corrige um nome se ele
ainda for o original.
"""

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.billing.models import Servico
from apps.laboratory.catalogo_padrao import EXAMES, MODELOS
from apps.laboratory.models import ModeloParametrosExame
from apps.settings.models import TipoExameLaboratorio


class Command(BaseCommand):
    help = "Configura secções, nomes e modelos do laboratório (simulação; use --apply para gravar)"

    def add_arguments(self, parser):
        parser.add_argument("--apply", action="store_true", help="Grava na base de dados")

    @transaction.atomic
    def handle(self, *args, **options):
        total = {"seccoes": 0, "nomes": 0, "modelos": 0, "modelos_mantidos": 0}
        ausentes = []
        for codigo, (categoria, nome_actual, nome_novo) in EXAMES.items():
            servico = Servico.objects.filter(codigo=codigo, categoria="LABORATORIO").first()
            if servico is None:
                ausentes.append(codigo)
                continue
            tipos = list(TipoExameLaboratorio.objects.filter(servico=servico))

            if nome_novo and servico.nome == nome_actual:
                self.stdout.write(f"  nome: «{nome_actual}» → «{nome_novo}»")
                servico.nome = nome_novo
                servico.save(update_fields=["nome", "updated_at"])
                total["nomes"] += 1
            for tipo in tipos:
                campos = []
                if nome_novo and tipo.nome == nome_actual:
                    tipo.nome = nome_novo
                    campos.append("nome")
                if tipo.categoria != categoria:
                    tipo.categoria = categoria
                    campos.append("categoria")
                    total["seccoes"] += 1
                if campos:
                    tipo.save(update_fields=[*campos, "updated_at"])

            linhas = MODELOS.get(codigo)
            if not linhas:
                continue
            if ModeloParametrosExame.objects.filter(nome_exame__iexact=servico.nome).exists():
                total["modelos_mantidos"] += 1
                continue
            ModeloParametrosExame.objects.create(nome_exame=servico.nome, parametros=linhas)
            total["modelos"] += 1

        for codigo in ausentes:
            self.stdout.write(self.style.WARNING(f"  serviço ausente no catálogo: {codigo}"))
        self.stdout.write(
            f"Secções: {total['seccoes']} | Nomes corrigidos: {total['nomes']} | "
            f"Modelos criados: {total['modelos']} | Modelos já existentes (mantidos): "
            f"{total['modelos_mantidos']} | Serviços ausentes: {len(ausentes)}"
        )
        if options["apply"]:
            self.stdout.write(self.style.SUCCESS("Gravado."))
        else:
            transaction.set_rollback(True)
            self.stdout.write("Simulação: nada foi gravado. Use --apply para gravar.")
