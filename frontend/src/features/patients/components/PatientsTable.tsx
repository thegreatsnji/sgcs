import { memo } from "react";
import { Link } from "react-router-dom";

import { PATIENT_GENDER_LABELS } from "@/constants/patients";
import { Table } from "@/design-system";
import type { PatientListItem } from "@/types/patient";
import { formatDisplayDateTime } from "@/utils/date";

import { PatientRowActions } from "./PatientRowActions";
import { getPatientAge } from "../utils/patientUtils";

interface PatientsTableProps {
  patients: PatientListItem[];
  onDeactivate: (patient: PatientListItem) => void;
  onActivate: (id: number) => void;
  onDelete: (patient: PatientListItem) => void;
}

function PatientsTableComponent({ patients, onDeactivate, onActivate, onDelete }: PatientsTableProps) {
  return (
    <Table<PatientListItem>
      flush
      data={patients}
      getRowKey={(patient) => patient.id}
      columns={[
        {
          key: "full_name",
          header: "Paciente",
          render: (patient) => (
            <div className="min-w-44">
              <Link
                to={`/patients/${patient.id}`}
                className="rounded font-medium text-text hover:underline focus-ring"
              >
                {patient.full_name}
              </Link>
              <p className="mt-0.5 text-xs text-text-muted tabular-nums">{patient.patient_number}</p>
            </div>
          ),
        },
        {
          key: "age",
          header: "Idade",
          render: (patient) => (
            <span className="tabular-nums">{getPatientAge(patient.birth_date) ?? "—"}</span>
          ),
        },
        {
          key: "gender",
          header: "Género",
          render: (patient) => (patient.gender ? PATIENT_GENDER_LABELS[patient.gender] : "—"),
        },
        {
          key: "phone",
          header: "Telefone",
          render: (patient) => (
            <span className="whitespace-nowrap tabular-nums">{patient.phone || "—"}</span>
          ),
        },
        {
          key: "updated_at",
          header: "Última actualização",
          render: (patient) => (
            <span className="whitespace-nowrap text-text-muted tabular-nums">
              {formatDisplayDateTime(patient.updated_at)}
            </span>
          ),
        },
        {
          key: "is_active",
          header: "Estado",
          render: (patient) =>
            patient.is_active ? "Activo" : <span className="font-medium text-text-muted">Inactivo</span>,
        },
        {
          key: "actions",
          header: "Acções",
          render: (patient) => (
            <PatientRowActions patient={patient} onDeactivate={onDeactivate} onActivate={onActivate} onDelete={onDelete} />
          ),
        },
      ]}
    />
  );
}

export const PatientsTable = memo(PatientsTableComponent);
