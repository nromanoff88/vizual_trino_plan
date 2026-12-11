import { useCallback, useEffect, useRef, useState } from 'react';
import type { NormalizedPlan } from '@/types/plan';
import type { ParseWorkerRequest, ParseWorkerResponse } from '@/workers/parseWorker';

export interface LoadStats {
  fileName: string;
  fileSizeBytes: number;
  parseMs: number;
}

export interface PlanLoaderState {
  plan: NormalizedPlan | null;
  loading: boolean;
  progress: { phase: string; percent: number } | null;
  error: string | null;
  loadStats: LoadStats | null;
  sampleAvailable: boolean;
  loadFile: (file: File) => void;
  loadSample: () => void;
  resetPlan: () => void;
}

export function usePlanLoader(): PlanLoaderState {
  const [plan, setPlan] = useState<NormalizedPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<{ phase: string; percent: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadStats, setLoadStats] = useState<LoadStats | null>(null);
  const [sampleAvailable, setSampleAvailable] = useState(false);
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    // Check if dev-only sample endpoint is served
    fetch('/__sample__/plan1.json', { method: 'HEAD' })
      .then((res) => {
        if (res.ok) setSampleAvailable(true);
      })
      .catch(() => {
        setSampleAvailable(false);
      });

    return () => {
      workerRef.current?.terminate();
    };
  }, []);

  const runWorker = useCallback((request: ParseWorkerRequest) => {
    workerRef.current?.terminate();
    const worker = new Worker(new URL('../workers/parseWorker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    setLoading(true);
    setError(null);
    setProgress({ phase: 'Starting worker...', percent: 5 });

    worker.onmessage = (event: MessageEvent<ParseWorkerResponse>) => {
      const msg = event.data;
      if (msg.type === 'progress') {
        setProgress({ phase: msg.phase, percent: msg.percent });
      } else if (msg.type === 'done') {
        setPlan(msg.plan);
        setLoadStats(msg.stats);
        setLoading(false);
        setProgress(null);
        worker.terminate();
        workerRef.current = null;
      } else if (msg.type === 'error') {
        setError(msg.message);
        setLoading(false);
        setProgress(null);
        worker.terminate();
        workerRef.current = null;
      }
    };

    worker.onerror = (err) => {
      setError(err.message || 'Worker crashed while parsing JSON');
      setLoading(false);
      setProgress(null);
      worker.terminate();
      workerRef.current = null;
    };

    worker.postMessage(request);
  }, []);

  const loadFile = useCallback(
    (file: File) => {
      runWorker({ type: 'parse-file', file });
    },
    [runWorker]
  );

  const loadSample = useCallback(() => {
    runWorker({ type: 'parse-url', url: '/__sample__/plan1.json', fileName: 'plan1.json' });
  }, [runWorker]);

  const resetPlan = useCallback(() => {
    setPlan(null);
    setError(null);
    setLoadStats(null);
    setProgress(null);
  }, []);

  return {
    plan,
    loading,
    progress,
    error,
    loadStats,
    sampleAvailable,
    loadFile,
    loadSample,
    resetPlan,
  };
}
