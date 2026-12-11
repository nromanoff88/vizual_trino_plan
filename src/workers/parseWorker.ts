import { normalizePlan } from '@/parser/normalizePlan';
import type { NormalizedPlan } from '@/types/plan';

export type ParseWorkerRequest =
  | { type: 'parse-file'; file: File }
  | { type: 'parse-url'; url: string; fileName: string };

export type ParseWorkerResponse =
  | { type: 'progress'; phase: string; percent: number }
  | {
      type: 'done';
      plan: NormalizedPlan;
      stats: {
        fileName: string;
        fileSizeBytes: number;
        parseMs: number;
      };
    }
  | { type: 'error'; message: string };

self.onmessage = async (event: MessageEvent<ParseWorkerRequest>) => {
  const startTime = performance.now();
  try {
    let text = '';
    let fileName = 'plan.json';
    let fileSizeBytes = 0;

    if (event.data.type === 'parse-file') {
      const file = event.data.file;
      fileName = file.name;
      fileSizeBytes = file.size;
      self.postMessage({
        type: 'progress',
        phase: `Reading ${fileName}...`,
        percent: 15,
      } satisfies ParseWorkerResponse);
      text = await file.text();
    } else {
      fileName = event.data.fileName;
      self.postMessage({
        type: 'progress',
        phase: `Fetching ${fileName}...`,
        percent: 15,
      } satisfies ParseWorkerResponse);
      const res = await fetch(event.data.url);
      if (!res.ok) {
        throw new Error(`Failed to fetch ${fileName}: HTTP ${res.status}`);
      }
      text = await res.text();
      fileSizeBytes = text.length;
    }

    self.postMessage({
      type: 'progress',
      phase: 'Parsing JSON payload...',
      percent: 45,
    } satisfies ParseWorkerResponse);

    let raw: unknown = JSON.parse(text);
    // Free text string immediately to reduce peak worker heap for 100MB files
    text = '';

    self.postMessage({
      type: 'progress',
      phase: 'Normalizing stages, operators & skew metrics...',
      percent: 75,
    } satisfies ParseWorkerResponse);

    const plan = normalizePlan(raw);
    // Drop raw parsed object reference immediately
    raw = null;

    self.postMessage({
      type: 'progress',
      phase: 'Finalizing hotspots & graph model...',
      percent: 95,
    } satisfies ParseWorkerResponse);

    const parseMs = Math.round(performance.now() - startTime);
    self.postMessage({
      type: 'done',
      plan,
      stats: { fileName, fileSizeBytes, parseMs },
    } satisfies ParseWorkerResponse);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error parsing Trino plan JSON';
    self.postMessage({
      type: 'error',
      message,
    } satisfies ParseWorkerResponse);
  }
};
