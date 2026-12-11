import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";

import { Input, Modal } from "@/design-system";
import { PATIENT_DOCUMENT_TYPE_LABELS } from "@/constants/patients";
import { documentUploadSchema, type DocumentUploadFormData } from "@/schemas/patientSchema";
import type { PatientDocumentType } from "@/types/patient";

import { SelectField } from "./SelectField";

interface DocumentUploadModalProps {
  open: boolean;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (data: DocumentUploadFormData) => void;
}

export function DocumentUploadModal({
  open,
  isSubmitting,
  onClose,
  onSubmit,
}: DocumentUploadModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DocumentUploadFormData>({
    resolver: zodResolver(documentUploadSchema),
    defaultValues: {
      document_type: "OUTRO",
      title: "",
      document_number: "",
      description: "",
      issued_at: "",
      expires_at: "",
    },
  });

  // Limpa ao abrir, e não ao enviar: se o envio falhar, o que foi preenchido mantém-se.
  useEffect(() => {
    if (open) reset();
  }, [open, reset]);

  return (
    <Modal
      open={open}
      title="Carregar documento"
      description="Escolha o ficheiro e identifique o documento."
      cancelLabel="Cancelar"
      confirmLabel={isSubmitting ? "A carregar…" : "Carregar"}
      confirmDisabled={isSubmitting}
      onClose={onClose}
      onConfirm={handleSubmit(onSubmit)}
    >
      <form className="grid gap-4" onSubmit={(event) => event.preventDefault()}>
        <div>
          <label htmlFor="document-file" className="mb-1.5 block text-sm font-medium text-text">
            Ficheiro
          </label>
          <input id="document-file" type="file" className="block w-full text-sm text-text" {...register("file")} />
          {errors.file?.message && <p className="mt-1 text-xs text-red-600">{errors.file.message}</p>}
        </div>
        <SelectField
          label="Tipo de documento"
          error={errors.document_type?.message}
          options={(Object.entries(PATIENT_DOCUMENT_TYPE_LABELS) as [PatientDocumentType, string][]).map(
            ([value, label]) => ({ value, label }),
          )}
          {...register("document_type")}
        />
        <Input label="Título" error={errors.title?.message} {...register("title")} />
        <Input label="N.º documento" error={errors.document_number?.message} {...register("document_number")} />
        <Input label="Descrição" error={errors.description?.message} {...register("description")} />
        <Input
          label="Emitido em"
          placeholder="DD/MM/AAAA"
          error={errors.issued_at?.message}
          {...register("issued_at")}
        />
        <Input
          label="Validade"
          placeholder="DD/MM/AAAA"
          error={errors.expires_at?.message}
          {...register("expires_at")}
        />
      </form>
    </Modal>
  );
}
