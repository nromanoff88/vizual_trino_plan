import { useState } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import type { NormalizedPlan } from '@/types/plan';
import type { SelectionTarget } from '@/components/graph/PlanGraphView';
import { OperatorInspector } from './OperatorInspector';
import { StageInspector } from './StageInspector';

interface InspectorDrawerProps {
  plan: NormalizedPlan;
  selection: SelectionTarget;
  onSelect: (target: SelectionTarget | null) => void;
  onClose: () => void;
}

export function InspectorDrawer({ plan, selection, onSelect, onClose }: InspectorDrawerProps) {
  const [wide, setWide] = useState(false);

  const planNode = selection.kind === 'node' ? plan.planNodeMap[selection.id] : null;
  const stage =
    selection.kind === 'stage'
      ? plan.stageMap[selection.id]
      : planNode
        ? plan.stageMap[planNode.stageId]
        : null;

  if (!planNode && !stage) {
    return null;
  }

  return (
    <aside
      className={`flex h-full shrink-0 flex-col border-l border-slate-800 bg-[#0d1322] shadow-2xl transition-all ${
        wide ? 'w-[660px]' : 'w-[510px]'
      } max-w-[92vw]`}
    >
      {/* Drawer Top Bar */}
      <div className="flex items-center justify-between border-b border-slate-800 bg-[#11192b] px-4 py-2.5">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {planNode ? 'Plan Node Inspector' : 'Stage Inspector'}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setWide((w) => !w)}
            title={wide ? 'Narrow panel' : 'Expand panel'}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
          >
            {wide ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close inspector"
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {planNode ? (
          <OperatorInspector
            plan={plan}
            node={planNode}
            onInspectStage={(stageId) => onSelect({ kind: 'stage', id: stageId })}
            onInspectNode={(globalKey) => onSelect({ kind: 'node', id: globalKey })}
          />
        ) : stage ? (
          <StageInspector
            plan={plan}
            stage={stage}
            initialTaskId={selection.focusTaskId}
            onInspectNode={(globalKey) => onSelect({ kind: 'node', id: globalKey })}
          />
        ) : null}
      </div>
    </aside>
  );
}
