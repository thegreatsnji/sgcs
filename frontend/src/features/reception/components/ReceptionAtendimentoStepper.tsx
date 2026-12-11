import { RECEPTION_ATENDIMENTO_STEPS, type ReceptionAtendimentoStepId } from "@/features/reception/constants/atendimentoSteps";

interface ReceptionAtendimentoStepperProps {
  current: ReceptionAtendimentoStepId;
  maxReachable?: ReceptionAtendimentoStepId;
  onStepClick?: (step: ReceptionAtendimentoStepId) => void;
}

export function ReceptionAtendimentoStepper({
  current,
  maxReachable = current,
  onStepClick,
}: ReceptionAtendimentoStepperProps) {
  return (
    <nav aria-label="Passos do atendimento">
      <ol className="grid grid-cols-4 gap-2 sm:gap-3">
        {RECEPTION_ATENDIMENTO_STEPS.map((step) => {
          const isCurrent = step.id === current;
          const isComplete = step.id < current;
          const canNavigate = step.id <= maxReachable && onStepClick;

          return (
            <li key={step.id}>
              <button
                type="button"
                disabled={!canNavigate}
                onClick={() => canNavigate && onStepClick(step.id)}
                aria-current={isCurrent ? "step" : undefined}
                className={`w-full border-t-2 pt-2 pb-1 text-left transition-colors focus-ring disabled:cursor-default ${
                  isCurrent || isComplete ? "border-primary-600" : "border-border"
                } ${canNavigate && !isCurrent ? "hover:border-primary-400" : ""}`}
              >
                <span className="block text-xs text-text-muted">
                  Passo {step.id}
                  {isComplete ? " ✓" : ""}
                </span>
                <span
                  className={`block text-sm ${isCurrent ? "font-semibold text-text" : "text-text-muted"}`}
                >
                  <span className="sm:hidden">{step.short}</span>
                  <span className="hidden sm:inline">{step.label}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
