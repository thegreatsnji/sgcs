import type { ReactNode } from "react";

import { Panel, PanelNote, TextLink } from "@/components/dashboards/DashboardKit";
import {
  ALLERGY_SEVERITY_LABELS,
  BLOOD_TYPE_LABELS,
  DOCUMENT_TYPE_LABELS,
  EMERGENCY_RELATIONSHIP_LABELS,
  MARITAL_STATUS_LABELS,
} from "@/constants/patients";
import type { PatientAllergy, PatientDetail } from "@/types/patient";
import { formatDisplayDate } from "@/utils/date";

function Details({ items }: { items: Array<[label: string, value: ReactNode]> }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-sm text-text-muted">{label}</dt>
          <dd className="mt-0.5 text-sm font-medium break-words text-text">{value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

function AllergyList({ allergies, failed }: { allergies?: PatientAllergy[]; failed: boolean }) {
  if (failed) {
    return <span className="text-red-700 dark:text-red-400">Não foi possível carregar</span>;
  }
  if (!allergies) return "A carregar…";
  if (allergies.length === 0) return "Nenhuma registada";
  return (
    <ul className="space-y-1">
      {allergies.map((allergy) => (
        <li key={allergy.id}>
          {allergy.allergen}{" "}
          <span className="font-normal text-text-muted">
            ({ALLERGY_SEVERITY_LABELS[allergy.severity].toLowerCase()})
          </span>
        </li>
      ))}
    </ul>
  );
}

interface PatientOverviewContentProps {
  patient: PatientDetail;
  /** Indefinido enquanto carrega: não confundir com «sem alergias». */
  allergies?: PatientAllergy[];
  allergiesFailed: boolean;
}

export function PatientOverviewContent({ patient, allergies, allergiesFailed }: PatientOverviewContentProps) {
  const contacts = patient.emergency_contacts ?? [];
  const address = [
    patient.address_street,
    patient.address_city,
    patient.address_region,
    patient.address_country,
  ];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Panel
        title="Resumo clínico"
        links={[{ to: `/patients/${patient.id}/clinical`, label: "Ver ficha clínica" }]}
      >
        <Details
          items={[
            ["Alergias", <AllergyList allergies={allergies} failed={allergiesFailed} />],
            [
              "Doenças crónicas",
              patient.chronic_diseases_count
                ? `${patient.chronic_diseases_count} ${patient.chronic_diseases_count === 1 ? "registada" : "registadas"}`
                : "Nenhuma registada",
            ],
            ["Grupo sanguíneo", patient.blood_type ? BLOOD_TYPE_LABELS[patient.blood_type] : null],
          ]}
        />
      </Panel>

      <Panel title="Contactos de emergência">
        {contacts.length > 0 ? (
          <ul className="divide-y divide-border px-5">
            {contacts.map((contact) => (
              <li key={contact.id} className="py-4 text-sm">
                <p className="font-medium text-text">
                  {contact.name}
                  {contact.is_primary && contacts.length > 1 ? (
                    <span className="font-normal text-text-muted"> · principal</span>
                  ) : null}
                </p>
                <p className="mt-0.5 text-text-muted tabular-nums">
                  {EMERGENCY_RELATIONSHIP_LABELS[contact.relationship]} · {contact.phone}
                </p>
                {contact.email ? <p className="mt-0.5 break-all text-text-muted">{contact.email}</p> : null}
              </li>
            ))}
          </ul>
        ) : (
          <PanelNote>Sem contactos registados.</PanelNote>
        )}
      </Panel>

      <Panel title="Dados pessoais">
        <Details
          items={[
            ["Data de nascimento", formatDisplayDate(patient.birth_date)],
            [
              "Documento",
              patient.document_number
                ? [patient.document_type ? DOCUMENT_TYPE_LABELS[patient.document_type] : null, patient.document_number]
                    .filter(Boolean)
                    .join(" ")
                : null,
            ],
            ["Nacionalidade", patient.nationality],
            ["Estado civil", patient.marital_status ? MARITAL_STATUS_LABELS[patient.marital_status] : null],
            ["Profissão", patient.occupation],
          ]}
        />
      </Panel>

      <Panel title="Contacto e morada">
        <Details
          items={[
            ["Telefone", patient.phone],
            ["E-mail", patient.email],
            ["Morada", address.filter(Boolean).join(", ")],
          ]}
        />
      </Panel>
    </div>
  );
}

/** A lista de alergias falhou: dizê-lo, em vez de parecer que não há nenhuma. */
export function AllergyLoadWarning({ patientId }: { patientId: number }) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
    >
      <p className="font-semibold">Não foi possível verificar as alergias deste paciente.</p>
      <p className="mt-0.5">
        Confirme com o paciente ou abra a{" "}
        <TextLink to={`/patients/${patientId}/clinical`}>ficha clínica</TextLink>.
      </p>
    </div>
  );
}
