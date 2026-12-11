import { IconSearch } from "@/components/icons";
import { PATIENT_GENDER_LABELS } from "@/constants/patients";

import { AGE_GROUP_LABELS, type AgeGroup } from "../utils/patientUtils";

const FIELD =
  "w-full rounded-lg border border-border bg-surface text-sm text-text outline-none transition focus:border-primary-500 focus:ring-2 focus:ring-primary-100 dark:focus:ring-primary-900";

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<[value: string, label: string]>;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`${FIELD} px-3 py-2`}
    >
      {options.map(([optionValue, optionLabel]) => (
        <option key={optionValue} value={optionValue}>
          {optionLabel}
        </option>
      ))}
    </select>
  );
}

interface PatientFiltersProps {
  search: string;
  gender: string;
  isActive: string;
  ageGroup: AgeGroup;
  onSearchChange: (value: string) => void;
  onGenderChange: (value: string) => void;
  onIsActiveChange: (value: string) => void;
  onAgeGroupChange: (value: AgeGroup) => void;
}

export function PatientFilters({
  search,
  gender,
  isActive,
  ageGroup,
  onSearchChange,
  onGenderChange,
  onIsActiveChange,
  onAgeGroupChange,
}: PatientFiltersProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-[minmax(0,1fr)_10rem_10rem_10rem]">
      <div className="relative sm:col-span-3 lg:col-span-1">
        <IconSearch className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-text-muted" />
        <input
          type="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Nome, telefone, documento ou n.º de processo"
          className={`${FIELD} py-2 pr-3 pl-10 placeholder:text-text-muted/70`}
          aria-label="Pesquisar pacientes"
        />
      </div>
      <FilterSelect
        label="Género"
        value={gender}
        onChange={onGenderChange}
        options={[["", "Todos os géneros"], ...Object.entries(PATIENT_GENDER_LABELS)]}
      />
      <FilterSelect
        label="Faixa etária"
        value={ageGroup}
        onChange={(value) => onAgeGroupChange(value as AgeGroup)}
        options={[["", "Todas as idades"], ...Object.entries(AGE_GROUP_LABELS)]}
      />
      <FilterSelect
        label="Estado"
        value={isActive}
        onChange={onIsActiveChange}
        options={[
          ["true", "Activos"],
          ["false", "Inactivos"],
          ["", "Activos e inactivos"],
        ]}
      />
    </div>
  );
}
