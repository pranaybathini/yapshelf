/** Small timing helpers shared by the benchmark and the perf test. */

export function time<T>(fn: () => T): { ms: number; value: T } {
  const start = performance.now();
  const value = fn();
  return { ms: performance.now() - start, value };
}

export async function timeAsync<T>(fn: () => Promise<T>): Promise<{ ms: number; value: T }> {
  const start = performance.now();
  const value = await fn();
  return { ms: performance.now() - start, value };
}

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[rank]!;
}

export const median = (values: number[]): number => percentile(values, 50);

/** Forces a full collection when Node runs with --expose-gc; returns whether it could. */
export function collect(): boolean {
  const gc = (globalThis as { gc?: () => void }).gc;
  if (!gc) return false;
  gc();
  gc();
  return true;
}

export function heapUsed(): number {
  collect();
  return process.memoryUsage().heapUsed;
}

export const mb = (bytes: number): string => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
export const ms = (n: number): string => (n >= 100 ? `${n.toFixed(0)} ms` : `${n.toFixed(2)} ms`);

/** Varied queries: words, prefixes, typos, several words, phrases, code-ish tokens. */
export const QUERIES: string[] = [
  'postgres', 'vacuum', 'replica', 'index', 'react', 'hydration', 'suspense', 'borrow', 'lifetime', 'ownership',
  'lisbon', 'alfama', 'tram', 'helm', 'ingress', 'autoscaler', 'tempo', 'taper', 'stripe', 'coupon',
  'monstera', 'compost', 'bm25', 'tokenizer', 'testflight',
  'post', 'rea', 'borr', 'kube', 'mar',
  'postgress', 'hydratoin', 'autoscaller', 'monsterra', 'tokeniser',
  'query planner', 'readiness probe', 'long run', 'feature flag', 'deep link slow',
  '"query planner"', '"pastel de nata"', '"push token" flaky',
  'select created_at', 'filter length', 'setval', 'def score',
  'decision use', 'next steps', 'how should we handle',
];
