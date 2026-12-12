import type { Appointment } from "@/types/appointment";
import { isToday } from "@/utils/date";

export function isAppointmentToday(appointment: Appointment): boolean {
  return isToday(appointment.consultation_date || appointment.scheduled_at);
}

/** Chegada física: marcação do dia ainda sem check-in na Receção. */
export function canConfirmArrival(appointment: Appointment): boolean {
  if (appointment.check_in) return false;
  if (!isAppointmentToday(appointment)) return false;
  return appointment.status === "AGENDADA" || appointment.status === "CONFIRMADA";
}

export function canConfirmBooking(appointment: Appointment): boolean {
  return appointment.status === "AGENDADA";
}

export function canCancelAppointment(appointment: Appointment): boolean {
  return (
    appointment.status === "AGENDADA" ||
    appointment.status === "CONFIRMADA" ||
    appointment.status === "EM_ESPERA"
  );
}

export function canStartConsultation(appointment: Appointment): boolean {
  return appointment.status === "CONFIRMADA" || appointment.status === "EM_ESPERA";
}
