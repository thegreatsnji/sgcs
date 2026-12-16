import { api } from "@/services/api/client";
import type { ApiEnvelope, PaginatedResponse } from "@/types/api";
import type {
  AltaImpressa,
  AltaMedica,
  EvolucaoClinica,
  HistoricoTerapeutico,
  Prescricao,
  PrescricaoImpressa,
  Tratamento,
} from "@/types/doctors";
import { unwrapApiData } from "@/utils/api-response";

async function getPaginated<T>(url: string, params?: object) {
  const { data } = await api.get<ApiEnvelope<PaginatedResponse<T>>>(url, { params });
  return unwrapApiData(data);
}

export const doctorsService = {
  listPrescriptions: (params?: { consulta?: number }) => getPaginated<Prescricao>("/prescriptions/", params),
  createPrescription: async (payload: object) => {
    const { data } = await api.post<ApiEnvelope<Prescricao>>("/prescriptions/", payload);
    return unwrapApiData(data);
  },
  approvePrescription: async (id: number) => {
    const { data } = await api.post<ApiEnvelope<Prescricao>>(`/prescriptions/${id}/approve/`);
    return unwrapApiData(data);
  },
  getPrescriptionPrint: async (id: number) => {
    const { data } = await api.get<ApiEnvelope<PrescricaoImpressa>>(`/prescriptions/${id}/imprimir/`);
    return unwrapApiData(data);
  },
  getDischargePrint: async (id: number) => {
    const { data } = await api.get<ApiEnvelope<AltaImpressa>>(`/discharges/${id}/imprimir/`);
    return unwrapApiData(data);
  },
  listTreatments: () => getPaginated<Tratamento>("/treatments/"),
  finishTreatment: async (id: number) => {
    const { data } = await api.post<ApiEnvelope<Tratamento>>(`/treatments/${id}/finish/`);
    return unwrapApiData(data);
  },
  listEvolutions: () => getPaginated<EvolucaoClinica>("/evolutions/"),
  createEvolution: async (payload: object) => {
    const { data } = await api.post<ApiEnvelope<EvolucaoClinica>>("/evolutions/", payload);
    return unwrapApiData(data);
  },
  getHistory: async (pacienteId: number) => {
    const { data } = await api.get<ApiEnvelope<HistoricoTerapeutico>>("/prescriptions/history/", {
      params: { paciente_id: pacienteId },
    });
    return unwrapApiData(data);
  },
  /** Alta da consulta, ou null se ainda não foi dada. */
  getDischarge: async (consulta: number) =>
    (await getPaginated<AltaMedica>("/discharges/", { consulta })).results[0] ?? null,
  createDischarge: async (payload: object) => {
    const { data } = await api.post<ApiEnvelope<Record<string, unknown>>>("/discharges/", payload);
    return unwrapApiData(data);
  },
  createFollowup: async (payload: object) => {
    const { data } = await api.post<ApiEnvelope<Record<string, unknown>>>("/followups/", payload);
    return unwrapApiData(data);
  },
};
