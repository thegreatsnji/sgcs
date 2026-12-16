"""Configuração inicial do laboratório, transcrita do impresso da clínica.

Fonte: «RESOLTADOS COMPLETO.docx» (folha de resultados em papel). Só entram os valores que
estão claros no impresso; os duvidosos ficam em branco e estão listados em
docs/LABORATORIO_VALORES_A_CONFIRMAR.md, à espera do técnico de laboratório.

Usado por ``manage.py configurar_laboratorio``.
"""

H = "HEMATOLOGIA"
B = "BIOQUIMICA"
C = "COAGULACAO"
I = "IMUNOLOGIA"  # noqa: E741
HO = "HORMONAS"
U = "URINA"
P = "PARASITOLOGIA"
M = "MICROBIOLOGIA"

# código do serviço → (categoria, nome actual no catálogo, nome corrigido ou None)
# O nome só é corrigido se ainda for exactamente o actual (não desfaz alterações da clínica).
EXAMES: dict[str, tuple[str, str, str | None]] = {
    # Hematologia
    "LAB-HEMO": (H, "Hemograma Completo", None),
    "LAB-GRUPO-SANGUINEO": (H, "Grupo Sanguíneo", None),
    "LAB-VELOCIDADE-SEDIMENTACAO": (H, "Velocidade Sedimentação", "Velocidade de Sedimentação (VSG)"),
    # Bioquímica
    "LAB-ACIDO-URICO": (B, "Acido úrico", "Ácido Úrico"),
    "LAB-ALBUMINA": (B, "Albumina", None),
    "LAB-AMILASE": (B, "Amiláse", "Amilase"),
    "LAB-BILIRRUBINA-DIRETA": (B, "Bilirrubina Direta", None),
    "LAB-BILIRRUBINA-INDIRETA": (B, "Bilirrubina Indireta", None),
    "LAB-BILIRRULINA-TOTAL": (B, "Bilirrulina Total", "Bilirrubina Total"),
    "LAB-CALCIO": (B, "Cálcio", None),
    "LAB-CARDIO-COMBO-CK-MB-TROPONINA-MIOGLOBINA": (
        B,
        "Cardio Combo (CK-MB Troponina, Mioglobina)",
        "Cardio Combo (CK-MB, Troponina, Mioglobina)",
    ),
    "LAB-CK-MB": (B, "CK-MB", None),
    "LAB-COLESTEROL-HDL": (B, "Colesterol HDL", None),
    "LAB-COLESTEROL-LDL": (B, "Colesterol LDL", None),
    "LAB-COLESTEROL-TOTAL": (B, "Colesterol Total", None),
    "LAB-CREATININA": (B, "Creatinina", None),
    "LAB-CREATININA-URINA-24-H": (B, "Creatinina Urina 24 H", "Creatinina na Urina (24 h)"),
    "LAB-FERRO-SERICO": (B, "Ferro Serico", "Ferro Sérico"),
    "LAB-FOSFATASSE-ALCALINA": (B, "Fosfatasse Alcalina", "Fosfatase Alcalina"),
    "LAB-FOSFORO": (B, "Fosforo", "Fósforo"),
    "LAB-GLICOSE": (B, "Glicose", None),
    "LAB-GOT-AST": (B, "GOT/AST", None),
    "LAB-GPT-ALT": (B, "GPT/ALT", None),
    "LAB-HEMOGLOBINA-GLICOSILADA": (B, "Hemoglobina glicosilada", "Hemoglobina Glicosilada (HbA1c)"),
    "LAB-IONOGRAMA": (B, "Ionograma", None),
    "LAB-MAGNESIO": (B, "Magnésio", None),
    "LAB-POTASSIO": (B, "Potássio", None),
    "LAB-PROTEINAS-TOTAL": (B, "Proteínas Total", "Proteínas Totais"),
    "LAB-PROTEINAS-URINARIAS-URINA-24-H": (
        B,
        "Proteínas Urinarias Urina 24 H",
        "Proteínas na Urina (24 h)",
    ),
    "LAB-TRIGLICERIDEOS": (B, "Triglicerídeos", None),
    "LAB-TROPONINA": (B, "Troponina", None),
    "LAB-UREIA": (B, "Ureia", None),
    "LAB-UREIA-NA-URINA-24H": (B, "Ureia na Urina 24H", "Ureia na Urina (24 h)"),
    "LAB-Y-GT": (B, "Y-GT", "Gama GT (GGT)"),
    # Coagulação
    "LAB-COAGULACAO": (C, "Coagulação", None),
    "LAB-COAGULOGRAMA": (C, "Coagulograma", None),
    "LAB-D-DIMEROS": (C, "D-Dimeros", "D-Dímeros"),
    "LAB-PT-INR": (C, "PT/INR", None),
    "LAB-PTT": (C, "PTT", None),
    "LAB-TEMPO-COAGULACAO": (C, "Tempo Coagulação", "Tempo de Coagulação"),
    "LAB-TEMPO-SANGRAMENTO": (C, "Tempo Sangramento", "Tempo de Sangramento"),
    # Imunologia
    "LAB-ANTICORPO-HBC-IGM": (I, "Anticorpo HBc IgM", None),
    "LAB-ANTICORPO-HBE": (I, "Anticorpo HBe", None),
    "LAB-ANTIGENIO-HBS": (I, "Antigénio HBs", None),
    "LAB-ANTIGENIO-HEPATITE-B": (I, "Antigénio Hepatite B", None),
    "LAB-ASTO": (I, "ASTO", None),
    "LAB-HBS-AG": (I, "HBS AG", "HBsAg"),
    "LAB-HCG": (I, "Teste de gravidez", None),
    "LAB-HCV": (I, "HCV", None),
    "LAB-HELICOBACTER-PYLORI": (I, "Helicobacter Pylori", None),
    "LAB-PROTEINA-C-REACTIVA": (I, "Proteína C Reactiva", None),
    "LAB-ROTAVIRUS": (I, "Rotavirus", "Rotavírus"),
    "LAB-SALMONELA-AG": (I, "Salmonela AG", "Salmonela Ag"),
    "LAB-SIFILIS-VDRL": (I, "Sifilis/VDRL", "Sífilis/VDRL"),
    "LAB-TESTE-DE-GRAVIDEZ": (I, "Teste de Gravidez", None),
    "LAB-TOXOPLASMOSE": (I, "Toxoplasmose", None),
    "LAB-TPHA": (I, "TPHA", None),
    "LAB-TUBERCULOSE-IGG-IGM": (I, "Tuberculose IGG IgM", "Tuberculose IgG/IgM"),
    "LAB-VIH-AG-AC-4A-GERACAO": (I, "VIH (AG/AC) 4a Geração", "VIH (Ag/Ac) 4.ª Geração"),
    "LAB-VIH-TESTE-RAPIDO": (I, "VIH TESTE Rapido", "VIH Teste Rápido"),
    "LAB-WIDAL": (I, "Widal", None),
    # Hormonas e marcadores
    "LAB-ESTRADIOL": (HO, "Estradiol", None),
    "LAB-FSH": (HO, "FSH", None),
    "LAB-LH": (HO, "LH", None),
    "LAB-PROGESTERONA": (HO, "Progesterona", None),
    "LAB-PROLACTINA": (HO, "Prolactina", None),
    "LAB-PSA": (I, "PSA", None),
    "LAB-T3": (HO, "T3", None),
    "LAB-T4": (HO, "T4", None),
    "LAB-TESTOSTERONA": (HO, "Testosterona", None),
    "LAB-TSH": (HO, "TSH", None),
    # Urina
    "LAB-URINA-TIPO-II": (U, "Urina Tipo II", None),
    "LAB-URINA-TIPO-II-NA-URINA-DE-24-H": (U, "Urina Tipo II Na Urina De 24 H", "Urina Tipo II (24 h)"),
    # Parasitologia
    "LAB-E-PARASITOLOGICO-DE-FEZES": (P, "E. Parasitológico De Fezes", "Exame Parasitológico de Fezes"),
    "LAB-GOTA-ESPESSA": (P, "Gota Espessa", None),
    # Microbiologia
    "LAB-BK": (M, "BK", None),
    "LAB-CLAMIDIA": (M, "Clamidia", "Clamídia"),
    "LAB-E-BACTERIOLOGICO-DE-FERIDAS": (M, "E. Bacteriológico De Feridas", "Exame Bacteriológico de Feridas"),
    "LAB-E-BACTERIOLOGICO-DE-FEZES": (M, "E. Bacteriológico De Fezes", "Exame Bacteriológico de Fezes"),
    "LAB-E-BACTERIOLOGICO-DE-URINA": (M, "E. Bacteriológico De Urina", "Exame Bacteriológico de Urina"),
    "LAB-E-BACTERIOLOGICO-DO-EXSUDADO-DO-TRATO-RE": (
        M,
        "E. Bacteriológico do exsudado do trato Respiratório Superior",
        "Exame Bacteriológico do Exsudado do Trato Respiratório Superior",
    ),
    "LAB-E-BACTERIOLOGICO-DO-EXSUDADO-URETRAL": (
        M,
        "E. Bacteriológico Do exsudado Uretral",
        "Exame Bacteriológico do Exsudado Uretral",
    ),
    "LAB-E-BACTERIOLOGICO-DO-EXSUDADOVAGINAL": (
        M,
        "E. Bacteriológico Do exsudadoVaginal",
        "Exame Bacteriológico do Exsudado Vaginal",
    ),
    "LAB-E-DIRETA-DO-EXSUDADO-VAGINAL": (
        M,
        "E. Direta Do exsudado Vaginal",
        "Exame Directo do Exsudado Vaginal",
    ),
    "LAB-TESTE-DE-KOH": (M, "Teste de Koh", "Teste de KOH"),
}


def linha(nome, unidade="", minimo="", maximo="", referencia="", h=None, m=None) -> dict:
    """h / m = (mínimo, máximo) de homens e mulheres, quando o impresso os separa."""
    dados = {
        "nome": nome,
        "unidade": unidade,
        "valor_minimo": minimo,
        "valor_maximo": maximo,
        "referencia": referencia,
    }
    if h or m:
        dados["por_sexo"] = {
            sexo: {"valor_minimo": limites[0], "valor_maximo": limites[1]}
            for sexo, limites in (("M", h), ("F", m))
            if limites
        }
    return dados


NEG = "Negativo"

# código do serviço → linhas do exame, pela ordem do impresso.
# «confirmar» = em branco de propósito (ver docs/LABORATORIO_VALORES_A_CONFIRMAR.md).
MODELOS: dict[str, list[dict]] = {
    "LAB-HEMO": [
        linha("WBC (Leucócitos)", "×10⁹/L"),  # confirmar: falta o máximo
        linha("LYM#", "×10⁹/L", "0.60", "4.10"),
        linha("MID#", "×10⁹/L", "0.10", "1.80"),
        linha("GRA#", "×10⁹/L", "2.00", "7.80"),
        linha("LYM%", "%", "20.00", "50.00"),
        linha("MID%", "%", "1.00", "15.00"),
        linha("GRA%", "%", "40.00", "70.00"),
        linha("RBC (Eritrócitos)", "×10¹²/L", "3.80", "5.80"),
        linha("HGB (Hemoglobina)", "g/dl", "11", "16.5"),
        linha("MCHC", "g/dl", "32", "36"),
        linha("MCH", "pg", "26.50", "33.50"),
        linha("MCV", "fL", "80.00", "99.00"),
        linha("RDW-CV", "%", "10.00", "15.00"),
        linha("RDW-SD", "fL", "35.00", "56.00"),
        linha("HCT (Hematócrito)", "%", "30.00", "50.00"),
        linha("PLT (Plaquetas)", "×10⁹/L"),  # confirmar: 100 – 300
        linha("MPV", "fL", "7.00", "11.00"),
        linha("PDW", "%", "10.00", "18.00"),
        linha("PCT", "%"),  # confirmar: 1.10 – 0.50 (invertido)
        linha("P-LCR", "%", "13.00", "43.00"),
    ],
    "LAB-GRUPO-SANGUINEO": [linha("Grupo sanguíneo")],
    "LAB-VELOCIDADE-SEDIMENTACAO": [
        linha("VSG — 1.ª hora", "mm/h", h=("", "10"), m=("", "20")),
        linha("VSG — 2.ª hora", "mm/h"),
    ],
    "LAB-CREATININA": [linha("Creatinina", "mg/dl", h=("0.7", "1.4"), m=("0.6", "1.1"))],
    "LAB-ACIDO-URICO": [linha("Ácido úrico", "mg/dl", h=("3.6", "7.7"), m=("2.5", "6.8"))],
    "LAB-COLESTEROL-TOTAL": [linha("Colesterol total", "mg/dl", "120", "240")],
    "LAB-COLESTEROL-LDL": [linha("Colesterol LDL", "mg/dl", "0", "100")],
    "LAB-COLESTEROL-HDL": [linha("Colesterol HDL", "mg/dl", h=("35", "65"), m=("45", "65"))],
    "LAB-UREIA": [linha("Ureia", "mg/dl", "15", "45")],
    "LAB-GLICOSE": [linha("Glicemia", "mg/dl")],  # confirmar: 94 – 126 ou 60 – 110
    "LAB-GOT-AST": [linha("GOT (AST)", "U/L", h=("", "38"), m=("", "31"))],
    "LAB-GPT-ALT": [linha("GPT (ALT)", "U/L", h=("", "40"), m=("", "32"))],
    "LAB-TRIGLICERIDEOS": [linha("Triglicerídeos", "mg/dl", h=("40", "160"), m=("35", "135"))],
    "LAB-FOSFATASSE-ALCALINA": [linha("Fosfatase alcalina (ALP)", "U/L", "98", "279")],
    "LAB-BILIRRULINA-TOTAL": [linha("Bilirrubina total", "mg/dl", "0", "1.1")],
    "LAB-BILIRRUBINA-DIRETA": [linha("Bilirrubina directa", "mg/dl", "0", "0.25")],
    "LAB-BILIRRUBINA-INDIRETA": [linha("Bilirrubina indirecta", "mg/dl", "0.001", "0.85")],
    "LAB-AMILASE": [linha("Amilase (AMY)", "U/L", "0", "90")],
    "LAB-Y-GT": [linha("Gama GT (GGT)", "U/L", h=("11", "50"), m=("7", "32"))],
    "LAB-CALCIO": [linha("Cálcio (Ca)", "mg/dl", "8.5", "12")],
    "LAB-FOSFORO": [linha("Fósforo (PHOS)", "mg/dl", "2.5", "5")],
    "LAB-CK-MB": [linha("CK-MB", "U/L", "0", "24")],
    "LAB-PROTEINAS-TOTAL": [linha("Proteínas totais", "g/dl", "6.6", "8.3")],
    # confirmar: homens «1.6 – 31.3» (provável falta de um algarismo)
    "LAB-FERRO-SERICO": [linha("Ferro sérico", "µmol/L", m=("7.16", "26.85"))],
    "LAB-POTASSIO": [linha("Potássio (K+)", "mEq/L")],  # confirmar: soro ou plasma
    "LAB-MAGNESIO": [linha("Magnésio (Mg)", "mg/dl", "1.6", "2.5")],
    "LAB-ALBUMINA": [linha("Albumina")],  # confirmar: 3.5 – 5 está em mg/dl
    "LAB-IONOGRAMA": [
        linha("Sódio (Na+)", "mEq/L", "135", "145"),
        linha("Potássio (K+)", "mEq/L"),  # confirmar: soro ou plasma
        linha("Cloro (Cl−)", "mmol/L", "95", "115"),
    ],
    "LAB-COAGULOGRAMA": [
        linha("Tempo de hemorragia", "min", "", "5"),
        linha("Tempo de coagulação", "min", "", "15"),
    ],
    "LAB-TEMPO-SANGRAMENTO": [linha("Tempo de hemorragia", "min", "", "5")],
    "LAB-TEMPO-COAGULACAO": [linha("Tempo de coagulação", "min", "", "15")],
    "LAB-HCV": [linha("HCV", referencia=NEG)],
    "LAB-HBS-AG": [linha("HBsAg", referencia=NEG)],
    "LAB-ANTIGENIO-HBS": [linha("HBsAg", referencia=NEG)],
    "LAB-SIFILIS-VDRL": [linha("VDRL", referencia=NEG)],
    "LAB-VIH-TESTE-RAPIDO": [linha("VIH", referencia=NEG)],
    "LAB-VIH-AG-AC-4A-GERACAO": [linha("VIH (Ag/Ac)", referencia=NEG)],
    "LAB-HELICOBACTER-PYLORI": [linha("Helicobacter pylori", referencia=NEG)],
    "LAB-PROTEINA-C-REACTIVA": [linha("PCR")],
    "LAB-ASTO": [linha("ASTO")],
    "LAB-PSA": [linha("PSA (teste rápido)")],
    "LAB-TOXOPLASMOSE": [linha("Toxoplasmose IgG"), linha("Toxoplasmose IgM", referencia=NEG)],
    "LAB-WIDAL": [linha("Widal TO"), linha("Widal TH"), linha("Paratyphoid")],
    "LAB-URINA-TIPO-II": [
        linha("Cor"),
        linha("Aspecto"),
        linha("Densidade", "", "1005", "1025"),
        linha("pH", "", "6", "7"),
        linha("Glucose", "mg/dl"),
        linha("Cetónicos", "mg/dl"),
        linha("Proteína", "mg/dl"),
        linha("Bilirrubina"),
        linha("Urobilinogénio", "mg/dl"),
        linha("Nitritos"),
        linha("Leucócitos", "Leu/µl"),
        linha("Sangue", "Erit/µl"),
        linha("Vitamina C (VC)"),
        linha("Sedimento — Células epiteliais"),
        linha("Sedimento — Leucócitos"),
        linha("Sedimento — Eritrócitos"),
        linha("Sedimento — Cilindros"),
        linha("Sedimento — Cristais"),
        linha("Sedimento — Leveduras"),
        linha("Sedimento — Parasitas"),
        linha("Sedimento — Bactérias"),
    ],
    "LAB-GOTA-ESPESSA": [linha("Plasmodium", referencia=NEG)],
    "LAB-E-DIRETA-DO-EXSUDADO-VAGINAL": [
        linha("Células epiteliais"),
        linha("Leucócitos"),
        linha("Leveduras"),
        linha("Fungos"),
        linha("Trichomonas"),
        linha("Neisseria"),
        linha("Clamídia"),
    ],
    "LAB-E-PARASITOLOGICO-DE-FEZES": [
        linha("Ovos"),
        linha("Quistos"),
        linha("Larvas"),
        linha("Parasitas"),
    ],
}
