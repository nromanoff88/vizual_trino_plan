import { useRef, useState } from 'react';
import { AlertCircle, FileJson, Loader2, Sparkles, Upload } from 'lucide-react';
import { formatBytes } from '@/parser/units';

interface DropZoneLandingProps {
  loading: boolean;
  progress: { phase: string; percent: number } | null;
  error: string | null;
  sampleAvailable: boolean;
  onFileSelected: (file: File) => void;
  onLoadSample: () => void;
}

export function DropZoneLanding({
  loading,
  progress,
  error,
  sampleAvailable,
  onFileSelected,
  onLoadSample,
}: DropZoneLandingProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onFileSelected(files[0]);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#090d16] px-6 py-12">
      <div className="w-full max-w-2xl space-y-6">
        {/* Title */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-800/60 bg-sky-950/50 px-3 py-1 text-xs font-medium text-sky-300">
            <Sparkles className="h-3.5 w-3.5" />
            Client-Side Web Worker Engine • Supports up to 100 MB JSON
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-100">
            Trino Query Plan Visualizer
          </h1>
          <p className="text-sm text-slate-400">
            Inspect deep operator telemetry, CPU/memory heatmaps, task & driver skew, Iceberg table
            metadata, and failure root causes directly from a Trino Query JSON export.
          </p>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => !loading && inputRef.current?.click()}
          className={`relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition-all ${
            loading
              ? 'border-sky-600/60 bg-[#0e1628] cursor-wait'
              : dragging
                ? 'border-sky-400 bg-sky-950/25 shadow-[0_0_40px_-10px_rgba(56,189,248,0.35)] cursor-pointer'
                : 'border-slate-700/80 bg-[#111827]/75 hover:border-sky-500/60 hover:bg-[#131d31] cursor-pointer'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />

          {loading ? (
            <div className="w-full max-w-md space-y-4">
              <Loader2 className="mx-auto h-10 w-10 animate-spin text-sky-400" />
              <div className="space-y-1">
                <div className="text-sm font-medium text-slate-100">
                  {progress?.phase ?? 'Processing plan...'}
                </div>
                <div className="font-mono text-xs text-slate-400">{progress?.percent ?? 0}%</div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-sky-500 transition-all duration-200"
                  style={{ width: `${progress?.percent ?? 10}%` }}
                />
              </div>
            </div>
          ) : (
            <>
              <div className="mb-4 rounded-xl border border-slate-700/70 bg-slate-900/90 p-3.5 text-sky-400">
                <Upload className="h-7 w-7" />
              </div>
              <div className="text-base font-semibold text-slate-100">
                Drop your Trino Query JSON file here
              </div>
              <p className="mt-1 text-xs text-slate-400">
                or click to browse • parsed locally in your browser (never uploaded)
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2 text-[11px] font-mono text-slate-500">
                <span className="rounded bg-slate-900 px-2 py-0.5 border border-slate-800">
                  /v1/query/&lt;queryId&gt; JSON
                </span>
                <span className="rounded bg-slate-900 px-2 py-0.5 border border-slate-800">
                  Trino 3xx / 4xx
                </span>
                <span className="rounded bg-slate-900 px-2 py-0.5 border border-slate-800">
                  Up to {formatBytes(100 * 1024 * 1024)}
                </span>
              </div>
            </>
          )}
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-700/70 bg-rose-950/30 p-3.5 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Failed to load Trino plan JSON</div>
              <div className="mt-0.5 font-mono text-rose-300/90">{error}</div>
            </div>
          </div>
        )}

        {sampleAvailable && !loading && (
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/90 px-4 py-2 text-xs font-medium text-slate-200 hover:border-sky-500/60 hover:bg-slate-800 cursor-pointer"
            >
              <FileJson className="h-4 w-4 text-sky-400" />
              <span>Load Sample Plan (plans_example/plan1.json)</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
