# Laboratório — valores a confirmar

Transcrição: `backend/apps/laboratory/catalogo_padrao.py`, carregada por `manage.py configurar_laboratorio --apply`
(sem `--apply` só simula; não altera preços nem modelos já existentes).
Estes valores do impresso da clínica tinham dúvidas e ficaram em branco até o técnico de laboratório confirmar.
Sem referência, o resultado aparece «Não avaliado», nunca «Normal».

| Parâmetro | No impresso | Dúvida |
|---|---|---|
| Hemograma — WBC (Leucócitos) | 4.000 (só um número) | Falta o máximo |
| Hemograma — PLT (Plaquetas) | 100 – 300 | Confirmar o mínimo (muitos laboratórios usam 150) |
| Hemograma — PCT | 1.10 – 0.50 | Os números estão trocados ou há um erro |
| Glicemia (jejum?) | 94 – 126 e 60 – 110 (Glicemia II) | Qual se usa? Para que serve a Glicemia II? |
| Potássio (K+) | soro 3.6 – 5.0 / plasma 3.5 – 4.6 | Que amostra usa o laboratório? |
| Albumina | 3.5 – 5 mg/dl | A unidade não será g/dl? |
| Ferro sérico — homens | 1.6 – 31.3 | O mínimo não será 11.6? |

Outras decisões pendentes: referências para crianças; HDL acima de 65; «Negativo» como resultado esperado nos testes
qualitativos (assumido, o impresso não o diz); exames repetidos no catálogo (teste de gravidez, HBsAg, coagulação);
Factor Reumatóide, Rubéola e CK, que estão no impresso mas não no catálogo.
