import { useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  FileCode2,
  FolderOpen,
  Microscope,
  Workflow,
} from 'lucide-react';
import type { ActiveTab, NormalizedPlan } from '@/types/plan';
import type { LoadStats } from '@/hooks/usePlanLoader';
import { formatBytes, formatDuration } from '@/parser/units';
import { getStateBadgeClass } from '@/utils/colors';

interface TopHeaderProps {
  plan: NormalizedPlan;
  loadStats: LoadStats | null;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onResetPlan: () => void;
}

export function TopHeader({
  plan,
  loadStats,
  activeTab,
  onTabChange,
  onResetPlan,
}: TopHeaderProps) {
  const [copied, setCopied] = useState(false);
  const qs = plan.queryStats;

  const copyQueryId = async () => {
    try {
      await navigator.clipboard.writeText(plan.meta.queryId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const kpis = [
    { label: 'Elapsed', val: formatDuration(qs.elapsedMs) },
    { label: 'Total CPU', val: formatDuration(qs.totalCpuMs) },
    { label: 'Blocked', val: formatDuration(qs.totalBlockedMs), warn: qs.totalBlockedMs > qs.totalCpuMs * 2 },
    { label: 'Peak Mem', val: formatBytes(qs.peakUserMemoryBytes) },
    { label: 'Peak Task', val: formatBytes(qs.peakTaskUserMemoryBytes) },
    { label: 'Phys Read', val: formatBytes(qs.physicalInputBytes) },
    { label: 'Shuffle', val: formatBytes(qs.internalNetworkInputBytes) },
    ...(qs.spilledDataBytes > 0
      ? [{ label: 'Spilled', val: formatBytes(qs.spilledDataBytes), warn: true }]
      : []),
  ];

  const tabs: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: 'graph', label: 'Plan Graph', icon: <Workflow className="h-3.5 w-3.5" /> },
    { id: 'sql', label: 'SQL & Tables', icon: <FileCode2 className="h-3.5 w-3.5" /> },
    { id: 'deepdive', label: 'Deep Dive & Metadata', icon: <Microscope className="h-3.5 w-3.5" /> },
  ];

  return (
    <header className="shrink-0 border-b border-slate-800 bg-[#0d1322] px-4 py-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Brand + Query ID + State */}
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5 text-sky-400">
            <Activity className="h-4 w-4" />
            <span className="text-xs font-bold tracking-tight text-slate-100">TrinoPlan</span>
          </div>

          <span className="text-slate-700">|</span>

          <button
            type="button"
            onClick={copyQueryId}
            title="Copy Query ID"
            className="flex items-center gap-1.5 rounded bg-slate-900/90 px-2 py-0.5 font-mono text-xs text-slate-200 border border-slate-800 hover:border-slate-700 cursor-pointer"
          >
            <span>{plan.meta.queryId}</span>
            {copied ? (
              <Check className="h-3 w-3 text-emerald-400" />
            ) : (
              <Copy className="h-3 w-3 text-slate-500" />
            )}
          </button>

          <span
            className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${getStateBadgeClass(plan.meta.state)}`}
          >
            {plan.meta.state}
          </span>

          {plan.meta.errorCode && (
            <span className="rounded bg-rose-950/90 border border-rose-700/70 px-2 py-0.5 font-mono text-[10px] text-rose-200">
              {plan.meta.errorCode.name}
            </span>
          )}

          <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 border border-slate-800">
            Trino {plan.meta.trinoVersion}
          </span>

          {loadStats && (
            <span className="hidden xl:inline-block font-mono text-[10px] text-slate-500">
              {loadStats.fileName} ({formatBytes(loadStats.fileSizeBytes)} in {loadStats.parseMs}ms)
            </span>
          )}
        </div>

        {/* Right: Tabs + Load New */}
        <div className="flex items-center gap-2">
          <nav className="flex rounded-lg border border-slate-800 bg-slate-950 p-0.5">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange(t.id)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-sky-500/20 text-sky-300 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={onResetPlan}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
          >
            <FolderOpen className="h-3.5 w-3.5 text-sky-400" />
            <span>Load JSON</span>
          </button>
        </div>
      </div>

      {/* KPI Ribbon */}
      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-2">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="flex items-baseline gap-1.5 rounded border border-slate-800/80 bg-[#090d16] px-2 py-0.5 text-[11px]"
          >
            <span className="text-slate-500">{k.label}</span>
            <span className={`font-mono font-semibold ${k.warn ? 'text-amber-300' : 'text-slate-200'}`}>
              {k.val}
            </span>
          </div>
        ))}
        <div className="ml-auto hidden md:flex items-center gap-2 font-mono text-[10px] text-slate-500">
          <span>{plan.stages.length} stages</span>
          <span>•</span>
          <span>{plan.planNodes.length} plan nodes</span>
          <span>•</span>
          <span>
            {qs.completedTasks}/{qs.totalTasks} tasks
          </span>
        </div>
      </div>
    </header>
  );
}
