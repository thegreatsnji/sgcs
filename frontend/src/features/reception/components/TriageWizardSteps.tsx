type WizardStep = "search" | "register" | "triage";

/** O registo rápido é só uma alternativa à pesquisa, por isso conta como o mesmo passo. */
const STEPS = ["Identificar utente", "Triagem"];

export function TriageWizardSteps({ current }: { current: WizardStep }) {
  const currentIndex = current === "triage" ? 1 : 0;

  return (
    <nav aria-label="Progresso da triagem">
      <ol className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {STEPS.map((label, index) => {
          const isCurrent = index === currentIndex;
          const reached = index <= currentIndex;

          return (
            <li
              key={label}
              aria-current={isCurrent ? "step" : undefined}
              className="flex items-center gap-2"
            >
              {index > 0 ? <span className="mr-1 h-px w-6 bg-border sm:w-10" aria-hidden /> : null}
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  reached ? "bg-primary-600 text-white" : "bg-surface-muted text-text-muted"
                }`}
              >
                {index + 1}
              </span>
              <span className={`text-sm ${isCurrent ? "font-semibold text-text" : "text-text-muted"}`}>
                {label}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export type { WizardStep };
