import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight, ExternalLink } from 'lucide-react';
import type { NormalizedPlan, PercentileDistribution, PlanNodeRecord } from '@/types/plan';
import {
  formatBytes,
  formatCompactNumber,
  formatDuration,
  formatNumber,
  formatPercent,
} from '@/parser/units';
import { getPlanNodeDoc, getRuntimeOperatorDoc, type DocLang } from '@/utils/operatorDocs';
import { DistributionChart } from '@/components/charts/DistributionChart';
import { TimeSeriesChart } from '@/components/charts/TimeSeriesChart';

interface OperatorInspectorProps {
  plan: NormalizedPlan;
  node: PlanNodeRecord;
  onInspectStage: (stageId: string) => void;
  onInspectNode: (globalKey: string) => void;
}

function formatGenericMetricValue(val: number | PercentileDistribution | string): string {
  if (typeof val === 'number') return formatNumber(val);
  if (typeof val === 'string') return val;
  if (val && typeof val === 'object' && 'p50' in val) {
    return `p50=${val.p50 ?? '-'} / max=${val.max ?? '-'}`;
  }
  return String(val);
}

export function OperatorInspector({
  plan,
  node,
  onInspectStage,
  onInspectNode,
}: OperatorInspectorProps) {
  const [showOutputs, setShowOutputs] = useState(false);
  const [showDoc, setShowDoc] = useState(true);
  const [docLang, setDocLang] = useState<DocLang>(() => {
    try {
      return localStorage.getItem('trino_plan_doc_lang') === 'ru' ? 'ru' : 'en';
    } catch {
      return 'en';
    }
  });

  const toggleDocLang = (lang: DocLang) => {
    setDocLang(lang);
    try {
      localStorage.setItem('trino_plan_doc_lang', lang);
    } catch {
      // ignore storage errors
    }
  };

  const nodeDoc = getPlanNodeDoc(node.name);
  const qs = plan.queryStats;
  const cpuShare = qs.totalCpuMs > 0 ? node.totalCpuMs / qs.totalCpuMs : 0;
  const memShare = qs.peakUserMemoryBytes > 0 ? node.peakUserMemoryBytes / qs.peakUserMemoryBytes : 0;
  const blockedShare = qs.totalBlockedMs > 0 ? node.blockedWallMs / qs.totalBlockedMs : 0;

  const descriptorEntries = Object.entries(node.descriptor);

  return (
    <div className="space-y-4">
      {/* Node Title & Stage Link */}
      <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-100">{node.name}</h2>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-sky-300 border border-slate-700">
                #{node.nodeId}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <button
                type="button"
                onClick={() => onInspectStage(node.stageId)}
                className="flex items-center gap-1 font-mono text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                <span>Stage {node.stageShortId}</span>
                <ExternalLink className="h-3 w-3" />
              </button>
              <span>•</span>
              <span className="font-mono">{node.totalDrivers} drivers</span>
              {node.remoteSourceStageIds.length > 0 && (
                <>
                  <span>•</span>
                  <span className="font-mono text-sky-300">
                    pulls from Stage{' '}
                    {node.remoteSourceStageIds.map((s) => s.split('.').pop()).join(', ')}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* What this node does */}
        <div className="mt-3 rounded-lg border border-sky-900/50 bg-[#0b1324] px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowDoc((v) => !v)}
              className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-300 hover:text-sky-200 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span>{docLang === 'ru' ? 'Зачем этот узел' : 'What this node does'}</span>
              <span className="rounded bg-slate-800/90 px-1.5 py-0.2 font-mono text-[9px] font-medium text-slate-300 border border-slate-700/70">
                {nodeDoc.category}
              </span>
              {showDoc ? (
                <ChevronDown className="h-3 w-3 text-slate-400" />
              ) : (
                <ChevronRight className="h-3 w-3 text-slate-400" />
              )}
            </button>

            <div className="flex rounded border border-slate-700/80 bg-slate-900 p-0.5 text-[10px] font-mono">
              <button
                type="button"
                onClick={() => toggleDocLang('en')}
                className={`rounded px-1.5 py-0.2 cursor-pointer ${
                  docLang === 'en' ? 'bg-sky-500/25 text-sky-200' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => toggleDocLang('ru')}
                className={`rounded px-1.5 py-0.2 cursor-pointer ${
                  docLang === 'ru' ? 'bg-sky-500/25 text-sky-200' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                RU
              </button>
            </div>
          </div>

          {showDoc && (
            <div className="mt-2 space-y-1.5 text-xs leading-relaxed">
              <p className="text-slate-200">{nodeDoc.summary[docLang]}</p>
              <div className="rounded bg-amber-950/30 border border-amber-800/40 px-2 py-1 text-[11px] text-amber-200/90">
                <span className="font-semibold text-amber-300">
                  {docLang === 'ru' ? 'На что смотреть: ' : 'Watch for: '}
                </span>
                {nodeDoc.watchFor[docLang]}
              </div>
            </div>
          )}
        </div>

        {/* KPI Rollup */}
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-lg bg-[#0b111e] p-2 border border-slate-800/80">
            <div className="text-[10px] text-slate-400">CPU Time</div>
            <div className="font-mono font-semibold text-slate-100">
              {formatDuration(node.totalCpuMs)}
              {cpuShare > 0 && (
                <span className="ml-1 text-[10px] text-sky-400">({formatPercent(cpuShare)})</span>
              )}
            </div>
          </div>
          <div className="rounded-lg bg-[#0b111e] p-2 border border-slate-800/80">
            <div className="text-[10px] text-slate-400">Peak User Memory</div>
            <div className="font-mono font-semibold text-slate-100">
              {formatBytes(node.peakUserMemoryBytes)}
              {memShare > 0 && (
                <span className="ml-1 text-[10px] text-amber-400">({formatPercent(memShare)})</span>
              )}
            </div>
          </div>
          <div className="rounded-lg bg-[#0b111e] p-2 border border-slate-800/80">
            <div className="text-[10px] text-slate-400">Wall / Blocked</div>
            <div className="font-mono text-slate-100">
              {formatDuration(node.totalWallMs)} /{' '}
              <span className={blockedShare >= 0.2 ? 'text-amber-300' : 'text-slate-300'}>
                {formatDuration(node.blockedWallMs)}
              </span>
            </div>
          </div>
          <div className="rounded-lg bg-[#0b111e] p-2 border border-slate-800/80">
            <div className="text-[10px] text-slate-400">Rows (In → Out)</div>
            <div className="font-mono text-slate-100">
              {formatCompactNumber(node.inputPositions)} → {formatCompactNumber(node.outputPositions)}
              {node.rowAmplification > 0 && (
                <span
                  className={`ml-1 text-[10px] ${
                    node.rowAmplification >= 5 ? 'text-rose-400 font-semibold' : 'text-slate-400'
                  }`}
                >
                  ({node.rowAmplification.toFixed(2)}x)
                </span>
              )}
            </div>
          </div>
        </div>

        {(node.physicalInputBytes > 0 || node.internalNetworkInputBytes > 0 || node.spilledDataBytes > 0) && (
          <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-mono">
            {node.physicalInputBytes > 0 && (
              <span className="rounded bg-emerald-950/60 border border-emerald-800/60 px-2 py-0.5 text-emerald-300">
                Phys Read: {formatBytes(node.physicalInputBytes)} ({formatDuration(node.physicalInputReadMs)})
              </span>
            )}
            {node.internalNetworkInputBytes > 0 && (
              <span className="rounded bg-sky-950/60 border border-sky-800/60 px-2 py-0.5 text-sky-300">
                Network In: {formatBytes(node.internalNetworkInputBytes)}
              </span>
            )}
            {node.spilledDataBytes > 0 && (
              <span className="rounded bg-rose-950/60 border border-rose-800/60 px-2 py-0.5 text-rose-300">
                Spilled: {formatBytes(node.spilledDataBytes)}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Plan Semantics: Descriptor, Details, Estimates */}
      {(descriptorEntries.length > 0 || node.details.length > 0 || node.estimates) && (
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Plan Semantics & Estimates
          </h3>

          {descriptorEntries.length > 0 && (
            <div className="space-y-1.5">
              {descriptorEntries.map(([k, v]) => (
                <div key={k} className="rounded bg-[#0b111e] px-2.5 py-1.5 border border-slate-800/80">
                  <div className="text-[10px] font-medium text-slate-400">{k}</div>
                  <div className="mt-0.5 break-all font-mono text-[11px] text-amber-200">
                    {typeof v === 'string' ? v : JSON.stringify(v)}
                  </div>
                </div>
              ))}
            </div>
          )}

          {node.details.length > 0 && (
            <div>
              <div className="mb-1 text-[10px] font-medium uppercase text-slate-500">Details / Expressions</div>
              <div className="max-h-44 overflow-y-auto rounded bg-[#0b111e] p-2 border border-slate-800/80 space-y-1 font-mono text-[11px] text-slate-300">
                {node.details.map((d, idx) => (
                  <div key={idx} className="break-all leading-relaxed">
                    {d}
                  </div>
                ))}
              </div>
            </div>
          )}

          {node.estimates && (
            <div className="rounded bg-[#0b111e] p-2.5 border border-slate-800/80">
              <div className="mb-1.5 text-[10px] font-medium uppercase text-slate-500">
                Optimizer Estimates vs Actual
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                <div>
                  <div className="text-slate-500 text-[10px]">Est. Rows</div>
                  <div className="text-slate-200">
                    {node.estimates.outputRowCount !== null
                      ? formatCompactNumber(node.estimates.outputRowCount)
                      : 'NaN'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 text-[10px]">Actual Out Rows</div>
                  <div className="text-sky-300">{formatCompactNumber(node.outputPositions)}</div>
                </div>
                <div>
                  <div className="text-slate-500 text-[10px]">Est. Max Mem</div>
                  <div className="text-slate-200">
                    {node.estimates.maxMemory !== null ? formatBytes(node.estimates.maxMemory) : 'NaN'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {node.outputs.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowOutputs((s) => !s)}
                className="flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-slate-100 cursor-pointer"
              >
                {showOutputs ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
                <span>Output Columns ({node.outputs.length})</span>
              </button>
              {showOutputs && (
                <div className="mt-1.5 max-h-40 overflow-y-auto rounded bg-[#0b111e] p-2 border border-slate-800/80 space-y-1 font-mono text-[11px]">
                  {node.outputs.map((col, idx) => (
                    <div key={`${col.name}-${idx}`} className="flex justify-between gap-2">
                      <span className="text-slate-200 truncate">{col.name}</span>
                      <span className="text-sky-400 shrink-0">{col.type}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Navigation to children / parent */}
      {(node.parentId || node.childrenIds.length > 0) && (
        <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
          {node.parentId && (
            <button
              type="button"
              onClick={() => onInspectNode(`${node.stageShortId}:${node.parentId}`)}
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-300 hover:border-sky-500/60 hover:text-sky-200 cursor-pointer"
            >
              ↑ Parent #{node.parentId}
            </button>
          )}
          {node.childrenIds.map((cid) => (
            <button
              key={cid}
              type="button"
              onClick={() => onInspectNode(`${node.stageShortId}:${cid}`)}
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-300 hover:border-sky-500/60 hover:text-sky-200 cursor-pointer"
            >
              ↓ Child #{cid}
            </button>
          ))}
        </div>
      )}

      {/* Underlying Trino Operators & Detailed Telemetry */}
      {node.operators.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5 text-xs text-slate-400">
          No runtime operator telemetry recorded for this node (stage may have been aborted before scheduling).
        </div>
      ) : (
        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Runtime Operators ({node.operators.length})
          </h3>

          {node.operators.map((op, idx) => {
            const totalPhaseMs = Math.max(1, op.totalCpuMs + op.blockedWallMs);
            const addPct = (op.addInputCpuMs / totalPhaseMs) * 100;
            const getPct = (op.getOutputCpuMs / totalPhaseMs) * 100;
            const finPct = (op.finishCpuMs / totalPhaseMs) * 100;
            const blkPct = (op.blockedWallMs / totalPhaseMs) * 100;

            const distEntries = Object.entries(op.distributions);
            const connEntries = Object.entries(op.connectorMetrics);
            const durEntries = Object.entries(op.durationMetrics);
            const cntEntries = Object.entries(op.countMetrics);
            const opDoc = getRuntimeOperatorDoc(op.operatorType);

            return (
              <div
                key={`${op.pipelineId}-${op.operatorId}-${idx}`}
                className="rounded-xl border border-slate-800 bg-[#111827] p-3.5 space-y-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-mono text-xs font-semibold text-sky-300">
                      {op.operatorType}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400">
                      pipeline {op.pipelineId} • op {op.operatorId} • {op.totalDrivers} drivers
                    </div>
                  </div>
                  {opDoc && (
                    <p className="mt-1 text-[11px] leading-snug text-slate-400">
                      {opDoc[docLang]}
                    </p>
                  )}
                </div>

                {/* CPU + Blocked stacked bar */}
                <div>
                  <div className="mb-1 flex justify-between text-[10px] font-mono text-slate-400">
                    <span>CPU Breakdown + Blocked</span>
                    <span>
                      CPU {formatDuration(op.totalCpuMs)} • Blocked {formatDuration(op.blockedWallMs)}
                    </span>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
                    {addPct > 0 && (
                      <div
                        className="bg-sky-500"
                        style={{ width: `${addPct}%` }}
                        title={`addInputCpu: ${formatDuration(op.addInputCpuMs)}`}
                      />
                    )}
                    {getPct > 0 && (
                      <div
                        className="bg-emerald-500"
                        style={{ width: `${getPct}%` }}
                        title={`getOutputCpu: ${formatDuration(op.getOutputCpuMs)}`}
                      />
                    )}
                    {finPct > 0 && (
                      <div
                        className="bg-violet-500"
                        style={{ width: `${finPct}%` }}
                        title={`finishCpu: ${formatDuration(op.finishCpuMs)}`}
                      />
                    )}
                    {blkPct > 0 && (
                      <div
                        className="bg-amber-500/80"
                        style={{ width: `${blkPct}%` }}
                        title={`blockedWall: ${formatDuration(op.blockedWallMs)}`}
                      />
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-mono text-slate-400">
                    <span>
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-sky-500 mr-1" />
                      addIn {formatDuration(op.addInputCpuMs)}
                    </span>
                    <span>
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 mr-1" />
                      getOut {formatDuration(op.getOutputCpuMs)}
                    </span>
                    <span>
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-violet-500 mr-1" />
                      finish {formatDuration(op.finishCpuMs)}
                    </span>
                    <span>
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-500 mr-1" />
                      blocked {formatDuration(op.blockedWallMs)}
                    </span>
                  </div>
                </div>

                {/* Calls, Bytes, Skew */}
                <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
                  <div className="rounded bg-[#0b111e] px-2 py-1 border border-slate-800/80">
                    <span className="text-slate-500">Input: </span>
                    <span className="text-slate-200">
                      {formatCompactNumber(op.inputPositions)} ({formatBytes(op.inputBytes)})
                    </span>
                  </div>
                  <div className="rounded bg-[#0b111e] px-2 py-1 border border-slate-800/80">
                    <span className="text-slate-500">Output: </span>
                    <span className="text-slate-200">
                      {formatCompactNumber(op.outputPositions)} ({formatBytes(op.outputBytes)})
                    </span>
                  </div>
                  <div className="rounded bg-[#0b111e] px-2 py-1 border border-slate-800/80">
                    <span className="text-slate-500">Peak Mem: </span>
                    <span className="text-slate-200">{formatBytes(op.peakUserMemoryBytes)}</span>
                  </div>
                  <div className="rounded bg-[#0b111e] px-2 py-1 border border-slate-800/80">
                    <span className="text-slate-500">Driver Skew CV: </span>
                    <span className={op.driverSkewCv >= 1.5 ? 'text-amber-300' : 'text-slate-200'}>
                      {op.driverSkewCv.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Time-Series Chart */}
                {op.timeSeries && <TimeSeriesChart series={op.timeSeries} />}

                {/* Distributions */}
                {distEntries.length > 0 && (
                  <div className="space-y-2">
                    {distEntries.map(([dName, dist]) => (
                      <DistributionChart key={dName} name={dName} dist={dist} />
                    ))}
                  </div>
                )}

                {/* Extra Duration / Counter / Connector Metrics */}
                {(durEntries.length > 0 || cntEntries.length > 0 || connEntries.length > 0) && (
                  <div className="rounded-lg border border-slate-800/90 bg-[#0b111e] p-2.5 space-y-1 text-[11px] font-mono">
                    <div className="text-[10px] font-sans font-semibold uppercase text-slate-500 mb-1">
                      Operator & Connector Metrics
                    </div>
                    {durEntries.map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2">
                        <span className="text-slate-400 truncate">{k}</span>
                        <span className="text-sky-300 shrink-0">{formatDuration(v)}</span>
                      </div>
                    ))}
                    {cntEntries.map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2">
                        <span className="text-slate-400 truncate">{k}</span>
                        <span className="text-slate-200 shrink-0">{formatNumber(v)}</span>
                      </div>
                    ))}
                    {connEntries.map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2">
                        <span className="text-emerald-400/90 truncate">{k}</span>
                        <span className="text-emerald-200 shrink-0">{formatGenericMetricValue(v)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
