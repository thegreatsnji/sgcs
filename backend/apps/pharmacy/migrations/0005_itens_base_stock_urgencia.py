# Itens da ficha da enfermagem (stock_final_validacao_enfermagem.xlsx) criados com quantidade 0,
# para a enfermagem só registar «Entrada» com o que contar na prateleira.
# Não inventa quantidades, não cria movimentos e não duplica medicamentos já existentes
# (ex.: «Ceftriaxona», «Diclofenac», «Nolotil» = metamizol, vindos do catálogo).

import unicodedata

from django.db import migrations

ITENS = [
    # (código, nome, categoria, nomes equivalentes já existentes)
    ("URG-CEFTRIAXONA-1G", "Ceftriaxona 1g", "MEDICAMENTO", ["ceftriaxona"]),
    ("URG-METAMIZOL-INJ", "Metamizol/Novalgina inj.", "MEDICAMENTO", ["metamizol", "novalgina", "nolotil"]),
    ("URG-DICLOFENAC-INJ", "Diclofenac inj.", "MEDICAMENTO", ["diclofenac"]),
    ("URG-PARACETAMOL-INF", "Paracetamol infusão", "MEDICAMENTO", ["paracetamol"]),
    ("URG-DEXAMETASONA", "Dexametasona", "MEDICAMENTO", ["dexametasona", "dexametazona"]),
    ("URG-FUROSEMIDA", "Furosemida", "MEDICAMENTO", ["furosemida"]),
    ("URG-ADRENALINA", "Adrenalina", "MEDICAMENTO", ["adrenalina", "epinefrina"]),
    ("URG-OXITOCINA", "Oxitocina", "MEDICAMENTO", ["oxitocina"]),
    ("URG-CATETER", "Cateter", "MATERIAL_CLINICO", ["cateter"]),
    ("URG-SERINGA", "Seringa", "MATERIAL_CLINICO", ["seringa"]),
    ("URG-COMPRESSA", "Compressa", "MATERIAL_CLINICO", ["compressa"]),
    ("URG-LUVAS", "Luvas", "MATERIAL_CLINICO", ["luvas"]),
    ("URG-BISTURI", "Bisturi", "MATERIAL_CLINICO", ["bisturi"]),
    ("URG-SONDA", "Sonda", "MATERIAL_CLINICO", ["sonda"]),
    ("URG-CLAMP", "Clamp", "MATERIAL_CLINICO", ["clamp"]),
    ("URG-ADESIVO", "Adesivo", "MATERIAL_CLINICO", ["adesivo"]),
    ("URG-TESTE-MALARIA", "Teste de Malária", "TESTE_RAPIDO", ["teste de malaria"]),
    ("URG-TESTE-WIDAL", "Teste Widal", "TESTE_RAPIDO", ["teste widal"]),
    ("URG-TESTE-HBSAG", "Teste HBsAg", "TESTE_RAPIDO", ["teste hbsag"]),
    ("URG-TESTE-HCG", "Teste HCG", "TESTE_RAPIDO", ["teste hcg"]),
    ("URG-FITA-GLICEMIA", "Fita de glicemia", "TESTE_RAPIDO", ["fita de glicemia"]),
]


def _norm(texto: str) -> str:
    sem_acentos = unicodedata.normalize("NFKD", texto or "").encode("ascii", "ignore").decode()
    return " ".join(sem_acentos.lower().split())


def _ja_existe(nomes_existentes: list[str], aliases: list[str]) -> bool:
    for nome in nomes_existentes:
        for alias in aliases:
            if nome == alias or nome.startswith(alias + " ") or nome.startswith(alias + "/"):
                return True
    return False


def criar_itens_base(apps, schema_editor):
    Item = apps.get_model("pharmacy", "MedicamentoUrgencia")
    nomes_existentes = [_norm(n) for n in Item.objects.values_list("nome", flat=True)]
    codigos_existentes = set(Item.objects.values_list("codigo", flat=True))
    for codigo, nome, categoria, aliases in ITENS:
        if codigo in codigos_existentes:
            continue
        if _ja_existe(nomes_existentes, [_norm(a) for a in aliases + [nome]]):
            continue
        Item.objects.create(
            codigo=codigo,
            nome=nome,
            categoria=categoria,
            quantidade_stock=0,
            activo=True,
            observacoes="Ficha da enfermagem — registar «Entrada» com a quantidade contada.",
        )
        nomes_existentes.append(_norm(nome))


class Migration(migrations.Migration):

    dependencies = [
        ("pharmacy", "0004_origem_stock_inicial_clinica"),
    ]

    # Reversão não apaga: os itens podem já ter movimentos de stock.
    operations = [
        migrations.RunPython(criar_itens_base, migrations.RunPython.noop),
    ]
