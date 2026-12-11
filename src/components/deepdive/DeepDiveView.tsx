import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  ChevronDown,
  ChevronRight,
  Clock,
  Cpu,
  Filter,
  HardDrive,
  Search,
  Server,
  Sliders,
} from 'lucide-react';
import type { FailureInfo, NormalizedPlan, PlanNodeRecord } from '@/types/plan';
import {
  formatBytes,
  formatCompactNumber,
  formatDuration,
  formatNumber,
  formatPercent,
} from '@/parser/units';
import { StageTimelineChart } from '@/components/charts/StageTimelineChart';

interface DeepDiveViewProps {
  plan: NormalizedPlan;
  onNavigateToNode: (globalKey: string) => void;
  onNavigateToStage: (stageId: string) => void;
}

type OpSortKey =
  | 'totalCpuMs'
  | 'totalWallMs'
  | 'blockedWallMs'
  | 'peakUserMemoryBytes'
  | 'physicalInputBytes'
  | 'internalNetworkInputBytes'
  | 'spilledDataBytes'
  | 'outputPositions'
  | 'rowAmplification';

function FailureBlock({ failure }: { failure: FailureInfo }) {
  const [showStack, setShowStack] = useState(false);

  return (
    <div className="space-y-2 text-xs font-mono">
      <div className="text-rose-200 font-semibold">{failure.message || failure.type}</div>
      {failure.type && (
        <div className="text-[11px] text-rose-400/80">Exception: {failure.type}</div>
      )}
      {failure.stack && failure.stack.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowStack((s) => !s)}
            className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
          >
            {showStack ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            <span>Stack Trace ({failure.stack.length} frames)</span>
          </button>
          {showStack && (
            <pre className="mt-1.5 max-h-56 overflow-auto rounded border border-rose-900/60 bg-[#090d16] p-2.5 text-[10px] text-slate-300 leading-relaxed">
              {failure.stack.join('\n')}
            </pre>
          )}
        </div>
      )}
      {failure.cause && (
        <div className="mt-2 border-l-2 border-rose-700/70 pl-3">
          <div className="mb-1 text-[10px] uppercase text-rose-400">Caused By</div>
          <FailureBlock failure={failure.cause} />
        </div>
      )}
    </div>
  );
}

export function DeepDiveView({
  plan,
  onNavigateToNode,
  onNavigateToStage,
}: DeepDiveViewProps) {
  const [opSearch, setOpSearch] = useState('');
  const [opSortKey, setOpSortKey] = useState<OpSortKey>('totalCpuMs');
  const [opSortAsc, setOpSortAsc] = useState(false);

  const qs = plan.queryStats;

  const sortedNodes = useMemo(() => {
    const q = opSearch.trim().toLowerCase();
    const filtered = plan.planNodes.filter((n) => {
      if (!q) return true;
      return (
        n.name.toLowerCase().includes(q) ||
        n.nodeId.toLowerCase().includes(q) ||
        `stage ${n.stageShortId}`.includes(q) ||
        n.operators.some((o) => o.operatorType.toLowerCase().includes(q))
      );
    });
    filtered.sort((a, b) => {
      const diff = a[opSortKey] - b[opSortKey];
      return opSortAsc ? diff : -diff;
    });
    return filtered;
  }, [plan.planNodes, opSearch, opSortKey, opSortAsc]);

  const toggleOpSort = (key: OpSortKey) => {
    if (opSortKey === key) setOpSortAsc((a) => !a);
    else {
      setOpSortKey(key);
      setOpSortAsc(false);
    }
  };

  const maxRuleTime = Math.max(
    1,
    ...qs.optimizerRulesSummaries.map((r) => r.totalTimeMs)
  );

  const phaseTimings = [
    { label: 'Queued', ms: qs.queuedMs, color: 'bg-slate-500' },
    { label: 'Resource Waiting', ms: qs.resourceWaitingMs, color: 'bg-amber-500' },
    { label: 'Analysis', ms: qs.analysisMs, color: 'bg-violet-500' },
    { label: 'Planning', ms: qs.planningMs, color: 'bg-indigo-500' },
    { label: 'Dispatching', ms: qs.dispatchingMs, color: 'bg-cyan-500' },
    { label: 'Execution', ms: qs.executionMs, color: 'bg-sky-500' },
    { label: 'Finishing', ms: qs.finishingMs, color: 'bg-emerald-500' },
  ];
  const maxPhaseMs = Math.max(1, ...phaseTimings.map((p) => p.ms));

  return (
    <div className="h-full overflow-y-auto p-5">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* 1. Failure & OOM Diagnostics */}
        {(plan.meta.failureInfo || plan.meta.errorCode) && (
          <section className="rounded-xl border border-rose-700/70 bg-rose-950/20 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertOctagon className="h-5 w-5 text-rose-400" />
                <h2 className="text-sm font-bold text-rose-200">Failure & Error Diagnostics</h2>
              </div>
              {plan.meta.errorCode && (
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span className="rounded bg-rose-950 border border-rose-600/70 px-2 py-0.5 text-rose-200 font-semibold">
                    {plan.meta.errorCode.name}
                  </span>
                  <span className="text-rose-400">
                    {plan.meta.errorCode.type} (#{plan.meta.errorCode.code})
                  </span>
                </div>
              )}
            </div>
            {plan.meta.failureInfo && <FailureBlock failure={plan.meta.failureInfo} />}
          </section>
        )}

        {/* 2. Stage Wall-Clock Timeline (Gantt) */}
        <StageTimelineChart plan={plan} onSelectStage={onNavigateToStage} />

        {/* 3. Top Operators & Resource Bottlenecks */}
        <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-sky-400" />
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  All Plan Operators ({sortedNodes.length})
                </h2>
                <p className="text-xs text-slate-400">
                  Click any row to jump directly to that node in the Plan Graph.
                </p>
              </div>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
              <input
                id="deepdive-op-search"
                name="deepdiveOpSearch"
                aria-label="Filter operators or stage"
                type="text"
                value={opSearch}
                onChange={(e) => setOpSearch(e.target.value)}
                placeholder="Filter operators or stage..."
                className="w-60 rounded-md border border-slate-700 bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-[420px] overflow-auto rounded-lg border border-slate-800">
            <table className="w-full text-left text-xs font-mono">
              <thead className="sticky top-0 bg-[#0b111e] text-[10px] uppercase text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-3 py-2">Stage / Node</th>
                  <th className="px-3 py-2">Plan Node & Operators</th>
                  {(
                    [
                      ['totalCpuMs', 'CPU'],
                      ['totalWallMs', 'Wall'],
                      ['blockedWallMs', 'Blocked'],
                      ['peakUserMemoryBytes', 'Peak Mem'],
                      ['physicalInputBytes', 'Phys Read'],
                      ['internalNetworkInputBytes', 'Shuffle In'],
                      ['outputPositions', 'Out Rows'],
                      ['rowAmplification', 'Amp'],
                    ] as Array<[OpSortKey, string]>
                  ).map(([key, label]) => (
                    <th
                      key={key}
                      onClick={() => toggleOpSort(key)}
                      className="px-2.5 py-2 text-right cursor-pointer hover:text-slate-100 whitespace-nowrap"
                    >
                      {label} {opSortKey === key ? (opSortAsc ? '↑' : '↓') : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {sortedNodes.map((n: PlanNodeRecord) => {
                  const cpuPct = qs.totalCpuMs > 0 ? n.totalCpuMs / qs.totalCpuMs : 0;
                  return (
                    <tr
                      key={n.globalKey}
                      onClick={() => onNavigateToNode(n.globalKey)}
                      className="cursor-pointer hover:bg-sky-950/30 transition-colors"
                    >
                      <td className="px-3 py-2 whitespace-nowrap text-slate-400">
                        S{n.stageShortId} <span className="text-sky-400">#{n.nodeId}</span>
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-sans font-medium text-slate-100">{n.name}</div>
                        {n.operators.length > 0 && (
                          <div className="text-[10px] text-slate-500 truncate max-w-[240px]">
                            {n.operators.map((o) => o.operatorType).join(' + ')}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2 text-right text-slate-100 whitespace-nowrap">
                        {formatDuration(n.totalCpuMs)}
                        {cpuPct >= 0.05 && (
                          <span className="ml-1 text-[10px] text-sky-400">
                            ({formatPercent(cpuPct)})
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-2 text-right text-slate-300 whitespace-nowrap">
                        {formatDuration(n.totalWallMs)}
                      </td>
                      <td
                        className={`px-2.5 py-2 text-right whitespace-nowrap ${
                          n.blockedWallMs > 300_000 ? 'text-amber-300' : 'text-slate-300'
                        }`}
                      >
                        {formatDuration(n.blockedWallMs)}
                      </td>
                      <td
                        className={`px-2.5 py-2 text-right whitespace-nowrap ${
                          n.peakUserMemoryBytes >= 1024 ** 3 ? 'text-amber-300 font-semibold' : 'text-slate-200'
                        }`}
                      >
                        {formatBytes(n.peakUserMemoryBytes)}
                      </td>
                      <td className="px-2.5 py-2 text-right text-emerald-300/90 whitespace-nowrap">
                        {n.physicalInputBytes > 0 ? formatBytes(n.physicalInputBytes) : '-'}
                      </td>
                      <td className="px-2.5 py-2 text-right text-sky-300/90 whitespace-nowrap">
                        {n.internalNetworkInputBytes > 0
                          ? formatBytes(n.internalNetworkInputBytes)
                          : '-'}
                      </td>
                      <td className="px-2.5 py-2 text-right text-slate-300 whitespace-nowrap">
                        {n.outputPositions > 0 ? formatCompactNumber(n.outputPositions) : '-'}
                      </td>
                      <td
                        className={`px-2.5 py-2 text-right whitespace-nowrap ${
                          n.rowAmplification >= 5 ? 'text-rose-400 font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {n.rowAmplification > 0 ? `${n.rowAmplification.toFixed(1)}x` : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* 4. Worker Nodes Health & Skew */}
        {plan.workers.length > 0 && (
          <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                Worker Nodes Health & Skew ({plan.workers.length} nodes)
              </h2>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[#0b111e] text-[10px] uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">Node ID</th>
                    <th className="px-3 py-2 text-right">Tasks</th>
                    <th className="px-3 py-2 text-right">Failed</th>
                    <th className="px-3 py-2 text-right">Aborted</th>
                    <th className="px-3 py-2 text-right">Max Task Peak Mem</th>
                    <th className="px-3 py-2 text-right">Total CPU</th>
                    <th className="px-3 py-2 text-right">Total Blocked</th>
                    <th className="px-3 py-2 text-right">Full GC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {plan.workers.map((w) => (
                    <tr key={w.nodeId} className="hover:bg-slate-800/30">
                      <td className="px-3 py-2 text-slate-200">{w.nodeId}</td>
                      <td className="px-3 py-2 text-right text-slate-300">{w.totalTasks}</td>
                      <td
                        className={`px-3 py-2 text-right ${
                          w.failedTasks > 0 ? 'text-rose-400 font-bold' : 'text-slate-500'
                        }`}
                      >
                        {w.failedTasks}
                      </td>
                      <td className="px-3 py-2 text-right text-amber-300/80">{w.abortedTasks}</td>
                      <td className="px-3 py-2 text-right text-slate-100 font-semibold">
                        {formatBytes(w.maxTaskPeakMemoryBytes)}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-300">
                        {formatDuration(w.totalCpuMs)}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-400">
                        {formatDuration(w.totalBlockedMs)}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-300">
                        {w.totalFullGcCount > 0
                          ? `${w.totalFullGcCount} (${formatDuration(w.totalFullGcMs)})`
                          : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 5. Dynamic Filters + Optimizer Rules */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Dynamic Filters */}
          <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-cyan-400" />
                <h2 className="text-sm font-semibold text-slate-100">Dynamic Filters</h2>
              </div>
              {qs.dynamicFiltersStats && (
                <div className="font-mono text-[11px] text-slate-400">
                  {qs.dynamicFiltersStats.dynamicFiltersCompleted}/
                  {qs.dynamicFiltersStats.totalDynamicFilters} completed •{' '}
                  {qs.dynamicFiltersStats.lazyDynamicFilters} lazy
                </div>
              )}
            </div>

            {!qs.dynamicFiltersStats ||
            qs.dynamicFiltersStats.dynamicFilterDomainStats.length === 0 ? (
              <div className="text-xs text-slate-400">No dynamic filter stats recorded.</div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-[#0b111e] text-[10px] uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">Filter ID</th>
                      <th className="px-3 py-2">Simplified Domain</th>
                      <th className="px-3 py-2 text-right">Collection Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {qs.dynamicFiltersStats.dynamicFilterDomainStats.map((df) => {
                      const isAll = df.simplifiedDomain === 'ALL';
                      const isNone = df.simplifiedDomain === 'NONE';
                      return (
                        <tr key={df.dynamicFilterId}>
                          <td className="px-3 py-2 text-slate-200">{df.dynamicFilterId}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                isAll
                                  ? 'bg-amber-950/80 border-amber-700/60 text-amber-300'
                                  : isNone
                                    ? 'bg-cyan-950/80 border-cyan-700/60 text-cyan-300'
                                    : 'bg-emerald-950/80 border-emerald-700/60 text-emerald-300'
                              }`}
                            >
                              {df.simplifiedDomain}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right text-slate-300">
                            {df.collectionDuration}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Optimizer Rules */}
          <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-violet-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                Top Optimizer Rules ({qs.optimizerRulesSummaries.length})
              </h2>
            </div>

            {qs.optimizerRulesSummaries.length === 0 ? (
              <div className="text-xs text-slate-400">No optimizer rule stats recorded.</div>
            ) : (
              <div className="max-h-64 overflow-auto rounded-lg border border-slate-800">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="sticky top-0 bg-[#0b111e] text-[10px] uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">Rule</th>
                      <th className="px-2 py-2 text-right">Invoked</th>
                      <th className="px-2 py-2 text-right">Applied</th>
                      <th className="px-3 py-2 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {qs.optimizerRulesSummaries.map((r) => (
                      <tr key={r.rule}>
                        <td className="px-3 py-1.5 text-slate-200" title={r.rule}>
                          <div>{r.shortRule}</div>
                          <div className="mt-1 h-1 w-full rounded bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-violet-500"
                              style={{ width: `${Math.max(2, (r.totalTimeMs / maxRuleTime) * 100)}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-2 py-1.5 text-right text-slate-400">
                          {formatNumber(r.invocations)}
                        </td>
                        <td className="px-2 py-1.5 text-right text-emerald-300">
                          {formatNumber(r.applied)}
                        </td>
                        <td className="px-3 py-1.5 text-right text-slate-200 whitespace-nowrap">
                          {formatDuration(r.totalTimeMs)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* 6. Exchange / FTE Metrics */}
        {qs.exchangeMetrics.length > 0 && (
          <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                External Exchange / FTE Metrics ({qs.exchangeMetrics.length})
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {qs.exchangeMetrics.map((grp) => (
                <div
                  key={grp.exchangeId}
                  className="rounded-lg border border-slate-800 bg-[#0b111e] p-3 space-y-2"
                >
                  <div className="font-mono text-xs font-semibold text-sky-300">
                    {grp.exchangeId}
                  </div>
                  <div className="space-y-1 text-[11px] font-mono">
                    {grp.metrics.map((m) => {
                      const shortName = m.name.replace(/^FileSystemExchange\./, '');
                      const isBytes = m.name.toLowerCase().includes('bytes');
                      return (
                        <div key={m.name} className="flex justify-between gap-2">
                          <span className="truncate text-slate-400" title={m.name}>
                            {shortName}
                          </span>
                          <span className="shrink-0 text-slate-200">
                            {m.kind === 'count' && m.total !== undefined
                              ? isBytes
                                ? formatBytes(m.total)
                                : formatNumber(m.total)
                              : m.kind === 'distribution'
                                ? `p50=${m.p50 != null ? (isBytes ? formatBytes(m.p50) : formatCompactNumber(m.p50)) : '-'} / max=${m.max != null ? (isBytes ? formatBytes(m.max) : formatCompactNumber(m.max)) : '-'}`
                                : String(m.raw ?? '-')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 7. Query Phase Timings & Session / Client Metadata */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Phase Timings */}
          <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-semibold text-slate-100">Query Phase Timings</h2>
            </div>

            <div className="space-y-2 text-xs">
              {phaseTimings.map((p) => (
                <div key={p.label} className="grid grid-cols-[120px_1fr_80px] items-center gap-3">
                  <span className="text-slate-400">{p.label}</span>
                  <div className="h-2.5 rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${p.color}`}
                      style={{ width: `${p.ms > 0 ? Math.max(2, (p.ms / maxPhaseMs) * 100) : 0}%` }}
                    />
                  </div>
                  <span className="text-right font-mono text-slate-200">{formatDuration(p.ms)}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-slate-800 pt-3 text-[11px] font-mono">
              <div>
                <span className="text-slate-500">Create: </span>
                <span className="text-slate-300">{plan.meta.createTimeIso ?? '-'}</span>
              </div>
              <div>
                <span className="text-slate-500">End: </span>
                <span className="text-slate-300">{plan.meta.endTimeIso ?? '-'}</span>
              </div>
              <div>
                <span className="text-slate-500">Retry Policy: </span>
                <span className="text-sky-300">{plan.meta.retryPolicy ?? 'NONE'}</span>
              </div>
              <div>
                <span className="text-slate-500">Resource Group: </span>
                <span className="text-slate-300">
                  {plan.meta.resourceGroupId.join('.') || '-'}
                </span>
              </div>
            </div>
          </section>

          {/* Session & ClientInfo */}
          <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-100">Session & Client Metadata</h2>

            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div className="rounded bg-[#0b111e] p-2 border border-slate-800/80">
                <div className="text-[10px] text-slate-500">User</div>
                <div className="text-slate-200">{plan.session.user}</div>
              </div>
              <div className="rounded bg-[#0b111e] p-2 border border-slate-800/80">
                <div className="text-[10px] text-slate-500">Source</div>
                <div className="text-slate-200">{plan.session.source ?? '-'}</div>
              </div>
              <div className="rounded bg-[#0b111e] p-2 border border-slate-800/80">
                <div className="text-[10px] text-slate-500">Catalog / Schema</div>
                <div className="text-slate-200">
                  {plan.session.catalog ?? '-'} / {plan.session.schema ?? '-'}
                </div>
              </div>
              <div className="rounded bg-[#0b111e] p-2 border border-slate-800/80">
                <div className="text-[10px] text-slate-500">Remote Address</div>
                <div className="text-slate-200">{plan.session.remoteUserAddress ?? '-'}</div>
              </div>
            </div>

            {plan.session.clientInfoParsed ? (
              <div className="rounded-lg border border-slate-800 bg-[#0b111e] p-2.5 space-y-1">
                <div className="text-[10px] font-semibold uppercase text-slate-500">
                  Client Info (Parsed JSON)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] font-mono">
                  {Object.entries(plan.session.clientInfoParsed).map(([k, v]) => (
                    <div key={k} className="truncate">
                      <span className="text-slate-500">{k}: </span>
                      <span className="text-sky-300">{String(v)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              plan.session.clientInfoRaw && (
                <div className="rounded-lg border border-slate-800 bg-[#0b111e] p-2.5 font-mono text-[11px] text-slate-300 break-all">
                  {plan.session.clientInfoRaw}
                </div>
              )
            )}

            {Object.keys(plan.session.systemProperties).length > 0 && (
              <div className="rounded-lg border border-slate-800 bg-[#0b111e] p-2.5 space-y-1 text-[11px] font-mono">
                <div className="text-[10px] font-sans font-semibold uppercase text-slate-500">
                  System Session Properties
                </div>
                {Object.entries(plan.session.systemProperties).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <span className="text-slate-400">{k}</span>
                    <span className="text-slate-200">{v}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
