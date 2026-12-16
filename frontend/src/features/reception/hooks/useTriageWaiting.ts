import { useQuery } from "@tanstack/react-query";

import { receptionService } from "@/services/reception";

export const TRIAGE_WAITING_KEY = ["triage-waiting"];

export function useTriageWaiting() {
  return useQuery({
    queryKey: TRIAGE_WAITING_KEY,
    queryFn: receptionService.getTriageWaiting,
    refetchInterval: 15_000,
  });
}
