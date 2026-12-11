import { useCallback, useState } from 'react';
import type { ActiveTab, Hotspot } from '@/types/plan';
import { usePlanLoader } from '@/hooks/usePlanLoader';
import { DropZoneLanding } from '@/components/layout/DropZoneLanding';
import { TopHeader } from '@/components/layout/TopHeader';
import { HotspotStrip } from '@/components/layout/HotspotStrip';
import { PlanGraphView, type SelectionTarget } from '@/components/graph/PlanGraphView';
import { SqlAndTablesView } from '@/components/sql/SqlAndTablesView';
import { DeepDiveView } from '@/components/deepdive/DeepDiveView';

export default function App() {
  const { plan, loading, progress, error, loadStats, sampleAvailable, loadFile, loadSample, resetPlan } =
    usePlanLoader();

  const [activeTab, setActiveTab] = useState<ActiveTab>('graph');
  const [selection, setSelection] = useState<SelectionTarget | null>(null);
  const [focusRequestToken, setFocusRequestToken] = useState(0);

  const navigateToNode = useCallback((globalKey: string) => {
    setActiveTab('graph');
    setSelection({ kind: 'node', id: globalKey });
    setFocusRequestToken((t) => t + 1);
  }, []);

  const navigateToStage = useCallback((stageId: string, focusTaskId?: string) => {
    setActiveTab('graph');
    setSelection({ kind: 'stage', id: stageId, focusTaskId });
    setFocusRequestToken((t) => t + 1);
  }, []);

  const handleSelectHotspot = useCallback(
    (h: Hotspot) => {
      if (h.target.tab === 'deepdive') {
        setActiveTab('deepdive');
        return;
      }
      if (h.target.planNodeGlobalKey) {
        navigateToNode(h.target.planNodeGlobalKey);
        return;
      }
      if (h.target.stageId) {
        navigateToStage(h.target.stageId, h.target.taskId);
        return;
      }
      setActiveTab(h.target.tab ?? 'deepdive');
    },
    [navigateToNode, navigateToStage]
  );

  const handleReset = useCallback(() => {
    setSelection(null);
    setActiveTab('graph');
    resetPlan();
  }, [resetPlan]);

  if (!plan) {
    return (
      <DropZoneLanding
        loading={loading}
        progress={progress}
        error={error}
        sampleAvailable={sampleAvailable}
        onFileSelected={loadFile}
        onLoadSample={loadSample}
      />
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#090d16] text-slate-200">
      <TopHeader
        plan={plan}
        loadStats={loadStats}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onResetPlan={handleReset}
      />

      <HotspotStrip hotspots={plan.hotspots} onSelectHotspot={handleSelectHotspot} />

      <main className="flex-1 overflow-hidden">
        {activeTab === 'graph' && (
          <PlanGraphView
            plan={plan}
            selection={selection}
            onSelect={setSelection}
            focusRequestToken={focusRequestToken}
          />
        )}
        {activeTab === 'sql' && <SqlAndTablesView plan={plan} />}
        {activeTab === 'deepdive' && (
          <DeepDiveView
            plan={plan}
            onNavigateToNode={navigateToNode}
            onNavigateToStage={(sid) => navigateToStage(sid)}
          />
        )}
      </main>
    </div>
  );
}
