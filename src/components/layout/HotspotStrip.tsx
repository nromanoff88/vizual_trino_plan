import { useState } from 'react';
import { AlertOctagon, AlertTriangle, ChevronDown, ChevronUp, Info } from 'lucide-react';
import type { Hotspot } from '@/types/plan';

interface HotspotStripProps {
  hotspots: Hotspot[];
  onSelectHotspot: (hotspot: Hotspot) => void;
}

export function HotspotStrip({ hotspots, onSelectHotspot }: HotspotStripProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (hotspots.length === 0) {
    return null;
  }

  return (
    <div className="shrink-0 border-b border-slate-800 bg-[#0b101d] px-4 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-200 cursor-pointer"
        >
          <span>Auto-Detected Hotspots ({hotspots.length})</span>
          {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>

        {!collapsed && (
          <div className="flex flex-1 flex-wrap items-center gap-1.5 overflow-x-auto pl-2">
            {hotspots.map((h) => {
              const cls =
                h.severity === 'critical'
                  ? 'border-rose-600/70 bg-rose-950/60 text-rose-200 hover:bg-rose-950'
                  : h.severity === 'warning'
                    ? 'border-amber-700/60 bg-amber-950/50 text-amber-200 hover:bg-amber-950'
                    : 'border-sky-700/60 bg-sky-950/50 text-sky-200 hover:bg-sky-950';

              const icon =
                h.severity === 'critical' ? (
                  <AlertOctagon className="h-3 w-3 text-rose-400 shrink-0" />
                ) : h.severity === 'warning' ? (
                  <AlertTriangle className="h-3 w-3 text-amber-400 shrink-0" />
                ) : (
                  <Info className="h-3 w-3 text-sky-400 shrink-0" />
                );

              return (
                <button
                  key={h.id}
                  type="button"
                  title={h.description}
                  onClick={() => onSelectHotspot(h)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] transition-colors cursor-pointer ${cls}`}
                >
                  {icon}
                  <span className="font-medium truncate max-w-[260px]">{h.title}</span>
                  <span className="rounded bg-black/30 px-1 py-0.2 font-mono text-[10px]">
                    {h.metricBadge}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
