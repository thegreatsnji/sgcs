"""Serializers de resultados laboratoriais."""

from rest_framework import serializers

from apps.authentication.models import UserRole
from apps.laboratory.constants import DEFAULT_EXAM_CATEGORY, EXAM_CATEGORY_LABELS
from apps.laboratory.models import (
    AnexoResultado,
    ParametroResultado,
    ResultadoCorreccao,
    ResultadoLaboratorial,
)
from apps.laboratory.services.laboratory_result_service import LaboratoryResultService


class ParametroResultadoSerializer(serializers.ModelSerializer):
    class Meta:
        model = ParametroResultado
        fields = (
            "id",
            "nome",
            "valor",
            "unidade",
            "valor_minimo",
            "valor_maximo",
            "referencia",
            "interpretacao",
            "ordem",
        )
        read_only_fields = ("id", "interpretacao")


class ParametroCreateSerializer(serializers.Serializer):
    nome = serializers.CharField(max_length=120)
    valor = serializers.CharField(max_length=100)
    unidade = serializers.CharField(required=False, allow_blank=True, default="", max_length=30)
    valor_minimo = serializers.CharField(required=False, allow_blank=True, default="", max_length=30)
    valor_maximo = serializers.CharField(required=False, allow_blank=True, default="", max_length=30)
    referencia = serializers.CharField(required=False, allow_blank=True, default="", max_length=60)
    ordem = serializers.IntegerField(required=False, default=0)


class AnexoResultadoSerializer(serializers.ModelSerializer):
    ficheiro_url = serializers.SerializerMethodField()
    nome_ficheiro = serializers.CharField(source="ficheiro.name", read_only=True)

    class Meta:
        model = AnexoResultado
        fields = ("id", "tipo", "descricao", "nome_ficheiro", "ficheiro_url", "created_at")
        read_only_fields = fields

    def get_ficheiro_url(self, obj) -> str | None:
        request = self.context.get("request")
        if obj.ficheiro and obj.ficheiro.file:
            if request:
                return request.build_absolute_uri(obj.ficheiro.file.url)
            return obj.ficheiro.file.url
        return None


class ResultadoCorreccaoSerializer(serializers.ModelSerializer):
    aberta_por_nome = serializers.SerializerMethodField()
    concluida_por_nome = serializers.SerializerMethodField()

    class Meta:
        model = ResultadoCorreccao
        fields = (
            "id",
            "motivo",
            "valores_anteriores",
            "aberta_por_nome",
            "created_at",
            "concluida_em",
            "concluida_por_nome",
        )
        read_only_fields = fields

    def get_aberta_por_nome(self, obj) -> str | None:
        return obj.aberta_por.get_full_name() if obj.aberta_por else None

    def get_concluida_por_nome(self, obj) -> str | None:
        return obj.concluida_por.get_full_name() if obj.concluida_por else None


class ResultadoLaboratorialSerializer(serializers.ModelSerializer):
    numero_pedido = serializers.CharField(source="pedido_laboratorial.numero_pedido", read_only=True)
    paciente_nome = serializers.CharField(source="pedido_laboratorial.paciente.full_name", read_only=True)
    paciente_id = serializers.IntegerField(source="pedido_laboratorial.paciente_id", read_only=True)
    paciente_codigo = serializers.CharField(
        source="pedido_laboratorial.paciente.patient_number", read_only=True
    )
    paciente_sexo = serializers.SerializerMethodField()
    paciente_sexo_label = serializers.SerializerMethodField()
    paciente_birth_date = serializers.DateField(
        source="pedido_laboratorial.paciente.birth_date", read_only=True, allow_null=True
    )
    paciente_idade = serializers.SerializerMethodField()
    paciente_telefone = serializers.CharField(
        source="pedido_laboratorial.paciente.phone", read_only=True, allow_null=True
    )
    data_pedido = serializers.DateTimeField(source="pedido_laboratorial.data_pedido", read_only=True)
    medico_externo = serializers.CharField(source="pedido_laboratorial.medico_externo", read_only=True)
    consulta_id = serializers.IntegerField(source="pedido_laboratorial.consulta_id", read_only=True)
    medico_nome = serializers.SerializerMethodField()
    responsavel_nome = serializers.SerializerMethodField()
    validado_por_nome = serializers.SerializerMethodField()
    exames_nomes = serializers.SerializerMethodField()
    categoria = serializers.SerializerMethodField()
    categoria_label = serializers.SerializerMethodField()
    parametros = ParametroResultadoSerializer(many=True, read_only=True)
    anexos = AnexoResultadoSerializer(many=True, read_only=True)
    editavel = serializers.BooleanField(source="is_editavel", read_only=True)
    correccoes = ResultadoCorreccaoSerializer(many=True, read_only=True)
    correccao_motivo = serializers.SerializerMethodField()

    class Meta:
        model = ResultadoLaboratorial
        fields = (
            "id",
            "pedido_laboratorial",
            "numero_pedido",
            "paciente_id",
            "paciente_nome",
            "paciente_codigo",
            "paciente_sexo",
            "paciente_sexo_label",
            "paciente_birth_date",
            "paciente_idade",
            "paciente_telefone",
            "data_pedido",
            "medico_externo",
            "consulta_id",
            "medico_nome",
            "exames_nomes",
            "categoria",
            "categoria_label",
            "estado",
            "responsavel",
            "responsavel_nome",
            "validado_por",
            "validado_por_nome",
            "data_resultado",
            "data_validacao",
            "data_publicacao",
            "observacoes",
            "conclusao",
            "parametros",
            "anexos",
            "editavel",
            "em_correccao",
            "correccao_motivo",
            "correccoes",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    def get_correccao_motivo(self, obj) -> str:
        aberta = next((c for c in obj.correccoes.all() if c.concluida_em is None), None)
        return aberta.motivo if aberta else ""

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        user = getattr(request, "user", None)
        is_lab = bool(
            user
            and (user.is_superuser or getattr(user, "role", None) in {UserRole.LABORATORIO, UserRole.ADMINISTRADOR})
        )
        # Fora do laboratório (médico): durante a correcção mostrar os últimos valores validados.
        if instance.em_correccao and not is_lab:
            visivel = LaboratoryResultService.valores_para_clinica(instance)
            data["conclusao"] = visivel["conclusao"]
            data["observacoes"] = visivel["observacoes"]
            data["parametros"] = visivel["parametros"]
        return data

    def get_medico_nome(self, obj) -> str | None:
        medico = obj.pedido_laboratorial.medico
        return medico.get_full_name() if medico else None

    def get_responsavel_nome(self, obj) -> str | None:
        return obj.responsavel.get_full_name() if obj.responsavel else None

    def get_validado_por_nome(self, obj) -> str | None:
        return obj.validado_por.get_full_name() if obj.validado_por else None

    def get_paciente_sexo(self, obj) -> str | None:
        return obj.pedido_laboratorial.paciente.gender or None

    def get_paciente_sexo_label(self, obj) -> str | None:
        from apps.patients.constants import PatientGender

        gender = obj.pedido_laboratorial.paciente.gender
        if not gender:
            return None
        try:
            return PatientGender(gender).label
        except ValueError:
            return gender

    def get_paciente_idade(self, obj) -> int | None:
        birth = obj.pedido_laboratorial.paciente.birth_date
        if not birth:
            return None
        from django.utils import timezone

        today = timezone.localdate()
        years = today.year - birth.year - ((today.month, today.day) < (birth.month, birth.day))
        return years if years >= 0 else None

    def get_exames_nomes(self, obj) -> list[str]:
        return [exame.nome_exame for exame in obj.pedido_laboratorial.exames.all()]

    def get_categoria(self, obj) -> str:
        """Secção da folha de resultados (um pedido tem um só exame)."""
        exame = next(iter(obj.pedido_laboratorial.exames.all()), None)
        return exame.categoria if exame else DEFAULT_EXAM_CATEGORY

    def get_categoria_label(self, obj) -> str:
        categoria = self.get_categoria(obj)
        return EXAM_CATEGORY_LABELS.get(categoria, categoria)


class ResultadoCreateSerializer(serializers.Serializer):
    pedido_laboratorial = serializers.IntegerField()
    observacoes = serializers.CharField(required=False, allow_blank=True, default="")
    conclusao = serializers.CharField(required=False, allow_blank=True, default="")
    parametros = ParametroCreateSerializer(many=True, required=False, default=list)

    def create(self, validated_data):
        user = self.context["request"].user
        request = self.context["request"]
        parametros = validated_data.pop("parametros", [])
        try:
            resultado = LaboratoryResultService.criar_resultado(
                validated_data["pedido_laboratorial"],
                user,
                observacoes=validated_data.get("observacoes", ""),
                conclusao=validated_data.get("conclusao", ""),
                request=request,
            )
            for idx, param in enumerate(parametros):
                param_data = dict(param)
                param_data["ordem"] = param_data.get("ordem") or idx
                LaboratoryResultService.adicionar_parametro(
                    resultado.pk,
                    user,
                    param_data,
                    request=request,
                )
            resultado.refresh_from_db()
            return resultado
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc


class ResultadoUpdateSerializer(serializers.Serializer):
    observacoes = serializers.CharField(required=False, allow_blank=True)
    conclusao = serializers.CharField(required=False, allow_blank=True)
    # Se enviado, substitui todos os parâmetros (permite corrigir valores antes de validar).
    parametros = ParametroCreateSerializer(many=True, required=False)

    def update(self, instance, validated_data):
        user = self.context["request"].user
        request = self.context["request"]
        try:
            return LaboratoryResultService.editar_resultado(
                instance.pk,
                user,
                observacoes=validated_data.get("observacoes"),
                conclusao=validated_data.get("conclusao"),
                parametros=validated_data.get("parametros"),
                request=request,
            )
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc
