"""Modelos do módulo Laboratório."""

from django.conf import settings
from django.db import models

from apps.appointments.constants import PedidoLaboratorioEstadoFaturacao
from apps.laboratory.constants import (
    DEFAULT_EXAM_CATEGORY,
    EXAM_CATEGORIES,
    InterpretacaoParametro,
    PedidoLaboratorialEstado,
    ResultadoLaboratorialEstado,
    TipoAnexoResultado,
)
from apps.reception.constants import QueuePriority
from core.mixins import TimestampMixin


class PedidoLaboratorial(TimestampMixin):
    numero_pedido = models.CharField("Número do pedido", max_length=20, unique=True)
    # Sem consulta = exame directo (walk-in) registado na Receção.
    consulta = models.ForeignKey(
        "appointments.Appointment",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="pedidos_laboratoriais",
        verbose_name="Consulta",
    )
    paciente = models.ForeignKey(
        "patients.Patient",
        on_delete=models.PROTECT,
        related_name="pedidos_laboratoriais",
        verbose_name="Paciente",
    )
    medico = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="pedidos_laboratoriais_solicitados",
        verbose_name="Médico",
    )
    pedido_consulta = models.OneToOneField(
        "appointments.PedidoLaboratorio",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="pedido_laboratorial",
        verbose_name="Pedido na consulta",
    )
    estado = models.CharField(
        "Estado",
        max_length=25,
        choices=PedidoLaboratorialEstado.choices,
        default=PedidoLaboratorialEstado.PENDENTE,
    )
    prioridade = models.CharField(
        "Prioridade",
        max_length=20,
        choices=QueuePriority.choices,
        default=QueuePriority.NORMAL,
    )
    data_pedido = models.DateTimeField("Data do pedido", auto_now_add=True)
    data_rececao = models.DateTimeField("Data de receção", null=True, blank=True)
    data_colheita = models.DateTimeField("Data de colheita", null=True, blank=True)
    data_conclusao = models.DateTimeField("Data de conclusão", null=True, blank=True)
    observacoes = models.TextField("Observações", blank=True)
    registado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="pedidos_lab_registados",
        verbose_name="Registado por",
    )
    # Exame directo: o pedido guarda o próprio estado de pagamento e serviço do catálogo
    # (nos pedidos da consulta isto vive em pedido_consulta).
    estado_faturacao = models.CharField(
        "Estado de faturação (exame directo)",
        max_length=30,
        choices=PedidoLaboratorioEstadoFaturacao.choices,
        blank=True,
        default="",
    )
    servico = models.ForeignKey(
        "billing.Servico",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="pedidos_laboratoriais_directos",
        verbose_name="Serviço (exame directo)",
    )
    medico_externo = models.CharField("Médico requisitante (externo)", max_length=150, blank=True)
    motivo_cancelamento = models.TextField("Motivo do cancelamento", blank=True)
    data_cancelamento = models.DateTimeField("Data de cancelamento", null=True, blank=True)

    class Meta:
        verbose_name = "Pedido laboratorial"
        verbose_name_plural = "Pedidos laboratoriais"
        ordering = ["-data_pedido"]
        indexes = [
            models.Index(fields=["estado", "data_pedido"], name="idx_lab_ped_estado_data"),
            models.Index(fields=["paciente", "data_pedido"], name="idx_lab_ped_paciente"),
            models.Index(fields=["numero_pedido"], name="idx_lab_ped_numero"),
        ]

    def __str__(self) -> str:
        return f"{self.numero_pedido} — {self.paciente.full_name}"

    @property
    def is_directo(self) -> bool:
        return self.consulta_id is None

    @property
    def is_finalizado(self) -> bool:
        return self.estado in {
            PedidoLaboratorialEstado.CONCLUIDO,
            PedidoLaboratorialEstado.CANCELADO,
        }


class ExameLaboratorial(TimestampMixin):
    pedido = models.ForeignKey(
        PedidoLaboratorial,
        on_delete=models.CASCADE,
        related_name="exames",
        verbose_name="Pedido",
    )
    nome_exame = models.CharField("Nome do exame", max_length=150)
    categoria = models.CharField(
        "Categoria",
        max_length=30,
        choices=EXAM_CATEGORIES,
        default=DEFAULT_EXAM_CATEGORY,
    )
    estado = models.CharField(
        "Estado",
        max_length=25,
        choices=PedidoLaboratorialEstado.choices,
        default=PedidoLaboratorialEstado.PENDENTE,
    )
    observacoes = models.TextField("Observações", blank=True)

    class Meta:
        verbose_name = "Exame laboratorial"
        verbose_name_plural = "Exames laboratoriais"
        ordering = ["id"]

    def __str__(self) -> str:
        return f"{self.nome_exame} ({self.pedido.numero_pedido})"


class ResultadoLaboratorial(TimestampMixin):
    pedido_laboratorial = models.OneToOneField(
        PedidoLaboratorial,
        on_delete=models.CASCADE,
        related_name="resultado",
        verbose_name="Pedido laboratorial",
    )
    estado = models.CharField(
        "Estado",
        max_length=25,
        choices=ResultadoLaboratorialEstado.choices,
        default=ResultadoLaboratorialEstado.EM_PROCESSAMENTO,
    )
    responsavel = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="resultados_laboratoriais",
        verbose_name="Responsável",
    )
    validado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="resultados_validados",
        verbose_name="Validado por",
    )
    data_resultado = models.DateTimeField("Data do resultado", null=True, blank=True)
    data_validacao = models.DateTimeField("Data de validação", null=True, blank=True)
    data_publicacao = models.DateTimeField("Data de publicação", null=True, blank=True)
    observacoes = models.TextField("Observações", blank=True)
    conclusao = models.TextField("Conclusão", blank=True)
    # Resultado validado reaberto para correcção; o médico vê os valores anteriores
    # (ResultadoCorreccao.valores_anteriores) com aviso até nova validação.
    em_correccao = models.BooleanField("Em correcção", default=False)

    class Meta:
        verbose_name = "Resultado laboratorial"
        verbose_name_plural = "Resultados laboratoriais"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["estado", "data_resultado"], name="idx_lab_res_estado_data"),
        ]

    def __str__(self) -> str:
        return f"Resultado — {self.pedido_laboratorial.numero_pedido}"

    @property
    def is_editavel(self) -> bool:
        from apps.laboratory.constants import RESULTADO_EDITABLE_STATUSES

        return self.estado in RESULTADO_EDITABLE_STATUSES


class ResultadoCorreccao(TimestampMixin):
    """Correcção de um resultado já validado — guarda os valores anteriores e o motivo."""

    resultado = models.ForeignKey(
        ResultadoLaboratorial,
        on_delete=models.CASCADE,
        related_name="correccoes",
        verbose_name="Resultado",
    )
    motivo = models.TextField("Motivo")
    valores_anteriores = models.JSONField("Valores anteriores", default=dict)
    aberta_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="correccoes_resultado_abertas",
        verbose_name="Aberta por",
    )
    concluida_em = models.DateTimeField("Concluída em", null=True, blank=True)
    concluida_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="correccoes_resultado_concluidas",
        verbose_name="Validada por",
    )

    class Meta:
        verbose_name = "Correcção de resultado"
        verbose_name_plural = "Correcções de resultados"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Correcção — {self.resultado}"


class ParametroResultado(TimestampMixin):
    resultado = models.ForeignKey(
        ResultadoLaboratorial,
        on_delete=models.CASCADE,
        related_name="parametros",
        verbose_name="Resultado",
    )
    nome = models.CharField("Nome", max_length=120)
    valor = models.CharField("Valor", max_length=100)
    unidade = models.CharField("Unidade", max_length=30, blank=True)
    valor_minimo = models.CharField("Valor mínimo", max_length=30, blank=True)
    valor_maximo = models.CharField("Valor máximo", max_length=30, blank=True)
    referencia = models.CharField(
        "Referência (texto)",
        max_length=60,
        blank=True,
        default="",
        db_default="",  # permite voltar à versão anterior do código sem falhar ao gravar
        help_text="Resultado esperado nos testes sem intervalo, ex.: «Negativo».",
    )
    interpretacao = models.CharField(
        "Interpretação",
        max_length=20,
        choices=InterpretacaoParametro.choices,
        default=InterpretacaoParametro.NAO_AVALIADO,
    )
    ordem = models.PositiveSmallIntegerField("Ordem", default=0)

    class Meta:
        verbose_name = "Parâmetro de resultado"
        verbose_name_plural = "Parâmetros de resultado"
        ordering = ["ordem", "id"]

    def __str__(self) -> str:
        return f"{self.nome}: {self.valor} {self.unidade}".strip()


class AnexoResultado(TimestampMixin):
    resultado = models.ForeignKey(
        ResultadoLaboratorial,
        on_delete=models.CASCADE,
        related_name="anexos",
        verbose_name="Resultado",
    )
    ficheiro = models.ForeignKey(
        "files.StoredFile",
        on_delete=models.PROTECT,
        related_name="anexos_resultado_laboratorial",
        verbose_name="Ficheiro",
    )
    tipo = models.CharField(
        "Tipo",
        max_length=10,
        choices=TipoAnexoResultado.choices,
    )
    descricao = models.CharField("Descrição", max_length=255, blank=True)

    class Meta:
        verbose_name = "Anexo de resultado"
        verbose_name_plural = "Anexos de resultado"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.tipo} — {self.resultado}"


class ModeloParametrosExame(TimestampMixin):
    """Linhas de um exame (nome, unidade, referência) guardadas pelo laboratório.

    Ao registar um novo resultado do mesmo exame, o formulário abre já com estas linhas
    — o técnico só escreve os valores. As referências vêm do próprio laboratório.
    """

    nome_exame = models.CharField("Exame", max_length=150, unique=True)
    parametros = models.JSONField("Parâmetros", default=list)
    actualizado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="modelos_parametros_exame",
        verbose_name="Actualizado por",
    )

    class Meta:
        verbose_name = "Modelo de parâmetros de exame"
        verbose_name_plural = "Modelos de parâmetros de exame"
        ordering = ["nome_exame"]

    def __str__(self) -> str:
        return self.nome_exame
