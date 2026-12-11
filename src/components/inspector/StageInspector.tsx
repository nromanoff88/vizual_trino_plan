import { Fragment, useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import type { NormalizedPlan, StageNode, TaskSummary } from '@/types/plan';
import { getStateBadgeClass } from '@/utils/colors';
import { formatBytes, formatCompactNumber, formatDuration } from '@/parser/units';
import { TaskDistributionChart } from '@/components/charts/TaskDistributionChart';

interface StageInspectorProps {
  plan: NormalizedPlan;
  stage: StageNode;
  initialTaskId?: string;
  onInspectNode: (globalKey: string) => void;
}

type TaskSortField = 'peakMemoryBytes' | 'cpuMs' | 'elapsedMs' | 'fullGcMs' | 'state';

export function StageInspector({
  plan,
  stage,
  initialTaskId,
  onInspectNode,
}: StageInspectorProps) {
  const [sortField, setSortField] = useState<TaskSortField>('peakMemoryBytes');
  const [sortAsc, setSortAsc] = useState(false);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(initialTaskId ?? null);

  const sortedTasks = useMemo(() => {
    const copy = [...stage.tasks];
    copy.sort((a, b) => {
      let diff = 0;
      if (sortField === 'state') {
        diff = a.state.localeCompare(b.state);
      } else {
        diff = a[sortField] - b[sortField];
      }
      return sortAsc ? diff : -diff;
    });
    return copy;
  }, [stage.tasks, sortField, sortAsc]);

  const toggleSort = (field: TaskSortField) => {
    if (sortField === field) {
      setSortAsc((a) => !a);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const renderFailureChain = (t: TaskSummary) => {
    if (t.failures.length === 0) return null;
    return (
      <div className="space-y-2">
        {t.failures.map((f, idx) => (
          <div key={idx} className="rounded border border-rose-800/70 bg-rose-950/30 p-2 font-mono text-[10px] overflow-hidden">
            <div className="font-semibold text-rose-300 break-words">
              {f.errorCode?.name || f.type || 'Failure'}: {f.message}
            </div>
            {f.cause && (
              <div className="mt-1 text-rose-200/80 break-words">
                Caused by: {f.cause.type}: {f.cause.message}
              </div>
            )}
            {f.stack && f.stack.length > 0 && (
              <pre className="mt-1.5 max-h-32 overflow-y-auto whitespace-pre-wrap break-all text-[9px] text-slate-400 leading-relaxed">
                {f.stack.slice(0, 12).join('\n')}
              </pre>
            )}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Stage Summary Header */}
      <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold font-mono text-slate-100">Stage {stage.shortId}</h2>
            <span
              className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${getStateBadgeClass(stage.state)}`}
            >
              {stage.state}
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            {stage.completedTasks}/{stage.totalTasks} tasks
            {stage.failedTasks > 0 && (
              <span className="ml-1 text-rose-400 font-semibold">({stage.failedTasks} failed)</span>
            )}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-lg bg-[#0b111e] p-2 border border-slate-800/80">
            <div className="text-[10px] text-slate-400">CPU / Scheduled</div>
            <div className="font-mono text-slate-100">
              {formatDuration(stage.totalCpuMs)} / {formatDuration(stage.totalScheduledMs)}
            </div>
          </div>
          <div className="rounded-lg bg-[#0b111e] p-2 border border-slate-800/80">
            <div className="text-[10px] text-slate-400">Peak Memory</div>
            <div className="font-mono font-semibold text-slate-100">
              {formatBytes(stage.peakUserMemoryBytes)}
            </div>
          </div>
          <div className="rounded-lg bg-[#0b111e] p-2 border border-slate-800/80">
            <div className="text-[10px] text-slate-400">Blocked / Wall Span</div>
            <div className="font-mono text-slate-100">
              {formatDuration(stage.totalBlockedMs)} /{' '}
              {stage.wallDurationMs > 0 ? formatDuration(stage.wallDurationMs) : '-'}
            </div>
          </div>
          <div className="rounded-lg bg-[#0b111e] p-2 border border-slate-800/80">
            <div className="text-[10px] text-slate-400">I/O (Phys / Net / Out)</div>
            <div className="font-mono text-[11px] text-slate-200">
              {formatBytes(stage.physicalInputBytes)} / {formatBytes(stage.internalNetworkInputBytes)} /{' '}
              {formatBytes(stage.outputBytes)}
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10px] font-mono">
          <span className="rounded bg-slate-900 border border-slate-800 px-2 py-0.5 text-slate-300">
            In Part: {stage.partitioningLabel}
          </span>
          <span className="rounded bg-slate-900 border border-slate-800 px-2 py-0.5 text-sky-300">
            Out Part: {stage.outputPartitioningLabel}
          </span>
          {stage.gcInfo && stage.gcInfo.totalFullGcSec > 0 && (
            <span className="rounded bg-amber-950/70 border border-amber-800/60 px-2 py-0.5 text-amber-300">
              Full GC: {stage.gcInfo.totalFullGcSec}s ({stage.gcInfo.fullGcTasks} tasks, max{' '}
              {stage.gcInfo.maxFullGcSec}s)
            </span>
          )}
        </div>
      </div>

      {/* Skew Summary */}
      {stage.tasks.length >= 2 && (
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Task Skew & Outliers
            </h3>
            {stage.skew.maxSkewRatio >= 2.0 && (
              <span className="flex items-center gap-1 rounded bg-amber-950/80 border border-amber-700/60 px-2 py-0.5 text-[10px] font-mono text-amber-300">
                <AlertTriangle className="h-3 w-3" />
                Max/Median {stage.skew.maxSkewRatio.toFixed(1)}x
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
            <div className="rounded bg-[#0b111e] p-2 border border-slate-800/80">
              <div className="text-[10px] text-slate-500">Mem Skew</div>
              <div className="text-slate-200">{stage.skew.peakMemory.maxToMedianRatio.toFixed(2)}x</div>
              <div className="text-[10px] text-slate-400">
                med {formatBytes(stage.skew.peakMemory.median)}
              </div>
            </div>
            <div className="rounded bg-[#0b111e] p-2 border border-slate-800/80">
              <div className="text-[10px] text-slate-500">CPU Skew</div>
              <div className="text-slate-200">{stage.skew.cpu.maxToMedianRatio.toFixed(2)}x</div>
              <div className="text-[10px] text-slate-400">
                med {formatDuration(stage.skew.cpu.median)}
              </div>
            </div>
            <div className="rounded bg-[#0b111e] p-2 border border-slate-800/80">
              <div className="text-[10px] text-slate-500">Rows Skew</div>
              <div className="text-slate-200">
                {stage.skew.inputPositions.maxToMedianRatio.toFixed(2)}x
              </div>
              <div className="text-[10px] text-slate-400">
                med {formatCompactNumber(stage.skew.inputPositions.median)}
              </div>
            </div>
          </div>

          <TaskDistributionChart
            tasks={stage.tasks}
            selectedTaskId={expandedTaskId}
            onSelectTask={(tid) => setExpandedTaskId((cur) => (cur === tid ? null : tid))}
          />
        </div>
      )}

      {/* Stage Plan Nodes Quick Jump */}
      {stage.planNodeIds.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Plan Nodes in Stage {stage.shortId} ({stage.planNodeIds.length})
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {stage.planNodeIds.map((nid) => {
              const gKey = `${stage.shortId}:${nid}`;
              const pn = plan.planNodeMap[gKey];
              if (!pn) return null;
              return (
                <button
                  key={gKey}
                  type="button"
                  onClick={() => onInspectNode(gKey)}
                  className="rounded border border-slate-700 bg-[#0b111e] px-2 py-1 font-mono text-[11px] text-slate-200 hover:border-sky-500/60 hover:text-sky-200 cursor-pointer"
                >
                  {pn.name} <span className="text-slate-500">#{nid}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Task Table */}
      {stage.tasks.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Tasks ({stage.tasks.length})
          </h3>
          <div className="max-h-96 overflow-y-auto overflow-x-hidden rounded border border-slate-800">
            <table className="w-full table-fixed text-left text-[10px] font-mono">
              <thead className="sticky top-0 bg-[#0b111e] text-[10px] uppercase text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="w-[74px] px-1.5 py-1.5">Task</th>
                  <th className="w-[62px] px-1.5 py-1.5 cursor-pointer hover:text-slate-200" onClick={() => toggleSort('state')}>
                    State
                  </th>
                  <th
                    className="px-1.5 py-1.5 text-right cursor-pointer hover:text-slate-200"
                    onClick={() => toggleSort('peakMemoryBytes')}
                  >
                    Mem {sortField === 'peakMemoryBytes' ? (sortAsc ? '↑' : '↓') : ''}
                  </th>
                  <th
                    className="w-[64px] px-1.5 py-1.5 text-right cursor-pointer hover:text-slate-200"
                    onClick={() => toggleSort('cpuMs')}
                  >
                    CPU {sortField === 'cpuMs' ? (sortAsc ? '↑' : '↓') : ''}
                  </th>
                  <th
                    className="w-[64px] px-1.5 py-1.5 text-right cursor-pointer hover:text-slate-200"
                    onClick={() => toggleSort('elapsedMs')}
                  >
                    Wall {sortField === 'elapsedMs' ? (sortAsc ? '↑' : '↓') : ''}
                  </th>
                  <th
                    className="w-[66px] px-1.5 py-1.5 text-right cursor-pointer hover:text-slate-200"
                    onClick={() => toggleSort('fullGcMs')}
                  >
                    GC {sortField === 'fullGcMs' ? (sortAsc ? '↑' : '↓') : ''}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {sortedTasks.map((t) => {
                  const isExp = expandedTaskId === t.taskId;
                  return (
                    <Fragment key={t.taskId}>
                      <tr
                        onClick={() => setExpandedTaskId(isExp ? null : t.taskId)}
                        className={`cursor-pointer hover:bg-slate-800/40 ${
                          isExp ? 'bg-sky-950/30' : t.state === 'FAILED' ? 'bg-rose-950/15' : ''
                        }`}
                      >
                        <td className="px-1.5 py-1.5 text-slate-200 truncate">
                          <span className="inline-flex items-center gap-1">
                            {isExp ? (
                              <ChevronDown className="h-3 w-3 text-slate-400 shrink-0" />
                            ) : (
                              <ChevronRight className="h-3 w-3 text-slate-500 shrink-0" />
                            )}
                            {t.shortTaskId}
                          </span>
                        </td>
                        <td className="px-1.5 py-1.5">
                          <span
                            className={`rounded border px-1 py-0.5 text-[9px] font-semibold ${getStateBadgeClass(t.state)}`}
                          >
                            {t.state}
                          </span>
                        </td>
                        <td className="px-1.5 py-1.5 text-right text-slate-200 whitespace-nowrap">
                          {formatBytes(t.peakMemoryBytes)}
                        </td>
                        <td className="px-1.5 py-1.5 text-right text-slate-300 whitespace-nowrap">
                          {formatDuration(t.cpuMs)}
                        </td>
                        <td className="px-1.5 py-1.5 text-right text-slate-300 whitespace-nowrap">
                          {formatDuration(t.elapsedMs)}
                        </td>
                        <td className="px-1.5 py-1.5 text-right text-slate-400 whitespace-nowrap">
                          {t.fullGcCount > 0 ? `${t.fullGcCount}/${formatDuration(t.fullGcMs)}` : '-'}
                        </td>
                      </tr>
                      {isExp && (
                        <tr className="bg-[#090d16]">
                          <td colSpan={6} className="p-2.5 space-y-2">
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-400">
                              <span>Node: <span className="text-slate-200">{t.nodeId}</span></span>
                              <span>Phys In: <span className="text-slate-200">{formatBytes(t.physicalInputBytes)}</span></span>
                              <span>Net In: <span className="text-slate-200">{formatBytes(t.networkInputBytes)}</span></span>
                              <span>Out: <span className="text-slate-200">{formatBytes(t.outputBytes)}</span></span>
                              <span>Blocked: <span className="text-slate-200">{formatDuration(t.blockedMs)}</span></span>
                            </div>
                            {renderFailureChain(t)}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
