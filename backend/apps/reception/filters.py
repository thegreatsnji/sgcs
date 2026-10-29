"""Filtros do módulo de receção."""

import django_filters

from apps.reception.models import ReceptionCheckIn, WaitingQueue


class WaitingQueueFilter(django_filters.FilterSet):
    status = django_filters.CharFilter(field_name="status")
    priority = django_filters.CharFilter(field_name="check_in__priority")
    patient = django_filters.NumberFilter(field_name="patient_id")
    doctor = django_filters.NumberFilter(method="filter_doctor")
    unassigned = django_filters.BooleanFilter(method="filter_unassigned")

    class Meta:
        model = WaitingQueue
        fields = ["status", "patient"]

    def filter_doctor(self, queryset, name, value):
        return queryset.filter(check_in__referrals__assigned_doctor_id=value).distinct()

    def filter_unassigned(self, queryset, name, value):
        if not value:
            return queryset
        return queryset.exclude(check_in__referrals__assigned_doctor__isnull=False)


class ReceptionHistoryFilter(django_filters.FilterSet):
    patient = django_filters.NumberFilter(field_name="patient_id")
    status = django_filters.CharFilter(field_name="status")
    priority = django_filters.CharFilter(field_name="priority")
    check_in_after = django_filters.DateTimeFilter(field_name="check_in_time", lookup_expr="gte")
    check_in_before = django_filters.DateTimeFilter(field_name="check_in_time", lookup_expr="lte")

    class Meta:
        model = ReceptionCheckIn
        fields = ["status", "priority", "patient"]
