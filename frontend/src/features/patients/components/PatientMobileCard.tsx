import { memo } from "react";
import { Link } from "react-router-dom";

import { PATIENT_GENDER_LABELS } from "@/constants/patients";
import type { PatientListItem } from "@/types/patient";

import { PatientRowActions } from "./PatientRowActions";
import { getPatientAge } from "../utils/patientUtils";

interface PatientMobileCardProps {
  patient: PatientListItem;
  onDeactivate: (patient: PatientListItem) => void;
  onActivate: (id: number) => void;
  onDelete: (patient: PatientListItem) => void;
}

function PatientMobileCardComponent({ patient, onDeactivate, onActivate, onDelete }: PatientMobileCardProps) {
  const age = getPatientAge(patient.birth_date);
  const details = [
    age !== null ? `${age} anos` : null,
    patient.gender ? PATIENT_GENDER_LABELS[patient.gender] : null,
    patient.phone,
  ].filter(Boolean);

  return (
    <li className="flex items-start justify-between gap-3 px-5 py-4">
      <div className="min-w-0">
        <Link
          to={`/patients/${patient.id}`}
          className="rounded font-medium break-words text-text hover:underline focus-ring"
        >
          {patient.full_name}
        </Link>
        <p className="mt-0.5 text-xs text-text-muted tabular-nums">
          {patient.patient_number}
          {patient.is_active ? null : " · Inactivo"}
        </p>
        {details.length > 0 ? (
          <p className="mt-1 text-sm text-text-muted tabular-nums">{details.join(" · ")}</p>
        ) : null}
      </div>
      <PatientRowActions patient={patient} onDeactivate={onDeactivate} onActivate={onActivate} onDelete={onDelete} />
    </li>
  );
}

export const PatientMobileCard = memo(PatientMobileCardComponent);
