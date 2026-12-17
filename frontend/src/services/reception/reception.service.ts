import { api } from "@/services/api/client";
import type { ApiEnvelope, PaginatedResponse } from "@/types/api";
import type { LabOrderOrigin, LaboratoryOrder } from "@/types/laboratory";
import type {
  AssignToDoctorPayload,
  AssignToDoctorResponse,
  CheckInPayload,
  CheckInResponse,
  ReceptionCheckIn,
  Referral,
  ReferralPayload,
  TriageWaitingEntry,
  WaitingQueueEntry,
} from "@/types/reception";
import { unwrapApiData } from "@/utils/api-response";

async function getPaginated<T>(url: string, params?: object) {
  const { data } = await api.get<ApiEnvelope<PaginatedResponse<T>>>(url, { params });
  return unwrapApiData(data);
}

export const receptionService = {
  checkIn: async (payload: CheckInPayload) => {
    const { data } = await api.post<ApiEnvelope<CheckInResponse>>(
      "/reception/check-in/",
      payload,
    );
    return unwrapApiData(data);
  },

  getTriageWaiting: async () => {
    const { data } = await api.get<ApiEnvelope<TriageWaitingEntry[]>>("/reception/triage-waiting/");
    return unwrapApiData(data);
  },

  sendToTriage: async (payload: { patient_id: number; urgente: boolean }) => {
    const { data } = await api.post<ApiEnvelope<TriageWaitingEntry>>("/reception/triage-waiting/", payload);
    return unwrapApiData(data);
  },

  removeTriageWaiting: async (id: number) => {
    const { data } = await api.post<ApiEnvelope<TriageWaitingEntry>>(`/reception/triage-waiting/${id}/remove/`);
    return unwrapApiData(data);
  },

  getQueue: async (params?: {
    status?: string;
    priority?: string;
    page?: number;
    doctor?: number | "unassigned";
    unassigned?: boolean;
  }) => {
    const query: Record<string, string | number | boolean | undefined> = {
      status: params?.status,
      priority: params?.priority,
      page: params?.page,
    };
    if (params?.doctor === "unassigned" || params?.unassigned) {
      query.unassigned = true;
    } else if (typeof params?.doctor === "number") {
      query.doctor = params.doctor;
    }
    return getPaginated<WaitingQueueEntry>("/reception/queue/", query);
  },

  updateQueueEntry: async (queueId: number, payload: { status: string }) => {
    const { data } = await api.patch<ApiEnvelope<WaitingQueueEntry>>(
      `/reception/queue/${queueId}/`,
      payload,
    );
    return unwrapApiData(data);
  },

  assignToDoctor: async (payload: AssignToDoctorPayload) => {
    const { data } = await api.post<ApiEnvelope<AssignToDoctorResponse>>(
      "/reception/assign-to-doctor/",
      payload,
    );
    return unwrapApiData(data);
  },

  getDoctorAssignmentOptions: async (
    patientId?: number,
    extra?: { queue_id?: number; check_in_id?: number },
  ) => {
    const { data } = await api.get<ApiEnvelope<import("@/types/reception").DoctorAssignmentOptions>>(
      "/reception/doctor-assignment-options/",
      {
        params: {
          patient_id: patientId,
          queue_id: extra?.queue_id,
          check_in_id: extra?.check_in_id,
        },
      },
    );
    return unwrapApiData(data);
  },

  getHistory: async (params?: { patient?: number; page?: number }) =>
    getPaginated<ReceptionCheckIn>("/reception/history/", params),

  createReferral: async (payload: ReferralPayload) => {
    const { data } = await api.post<ApiEnvelope<Referral>>("/reception/referrals/", payload);
    return unwrapApiData(data);
  },

  getPendingClinicalLabOrders: async (params?: { estado_faturacao?: string }) => {
    const { data } = await api.get<
      ApiEnvelope<
        Array<{
          id: number;
          paciente_id: number;
          paciente_nome: string;
          paciente_codigo: string;
          tipo_exame: string;
          estado_faturacao: string;
          estado_faturacao_label: string;
          prioridade: string;
          created_at: string;
          servico: { id: number; codigo: string; nome: string } | null;
          /** CONSULTA = pedido do médico; DIRECTO = exame directo (sem consulta); IMAGIOLOGIA = ecografia pedida na consulta. */
          origem: LabOrderOrigin;
          numero_pedido?: string;
        }>
      >
    >("/reception/pending-clinical-lab-orders/", { params });
    return unwrapApiData(data);
  },

  markLabOrderBilled: async (orderId: number, origem: LabOrderOrigin = "CONSULTA") => {
    const { data } = await api.post<
      ApiEnvelope<{ id: number; estado_faturacao: string; already_regularized: boolean }>
    >(`/reception/mark-lab-order-billed/${orderId}/`, {}, {
      params: origem === "CONSULTA" ? undefined : { origem },
    });
    return unwrapApiData(data);
  },

  cancelImagingOrder: async (orderId: number) => {
    const { data } = await api.post<ApiEnvelope<{ id: number }>>(`/reception/imaging-orders/${orderId}/cancel/`);
    return unwrapApiData(data);
  },

  createLabWalkIn: async (payload: {
    patient_id: number;
    servico_ids: number[];
    prioridade?: string;
    medico_externo?: string;
    observacoes?: string;
  }) => {
    const { data } = await api.post<ApiEnvelope<LaboratoryOrder[]>>(
      "/reception/lab-walk-in/",
      payload,
    );
    return unwrapApiData(data);
  },
};
