import { Panel, PanelNote } from "@/components/dashboards/DashboardKit";
import { UI_COPY } from "@/constants/uiCopy";
import { ReceptionQueuePreviewList } from "@/features/reception/components/ReceptionQueuePreviewList";
import type { ReceptionQueuePreviewEntry } from "@/features/reception/components/ReceptionQueuePreviewList";

export function ReceptionQueueNowCard({
  entries,
}: {
  entries: ReceptionQueuePreviewEntry[];
}) {
  const copy = UI_COPY.reception;

  return (
    <Panel title={copy.queueSection} links={[{ to: "/reception/queue", label: copy.openQueue }]}>
      {entries.length === 0 ? (
        <PanelNote>
          {copy.queueEmpty} {copy.queueEmptyHint}
        </PanelNote>
      ) : (
        <div className="px-5 py-4">
          <ReceptionQueuePreviewList entries={entries.slice(0, 8)} />
        </div>
      )}
    </Panel>
  );
}
