"""Paginação padronizada da API."""

from rest_framework.pagination import PageNumberPagination

from core.constants import DEFAULT_PAGE_SIZE


class StandardPagination(PageNumberPagination):
    page_size = DEFAULT_PAGE_SIZE
    page_size_query_param = "page_size"
    max_page_size = 100


class CatalogPagination(StandardPagination):
    """Catálogo de serviços: os ecrãs de fatura carregam-no inteiro (centenas de itens)."""

    max_page_size = 1000
