/**
 * Request budgets for functions anyone may call: how many calls a minute one
 * client, and everyone together, may make to one function, so anonymous
 * load on an expensive read (search) always leaves room for the rest of the
 * api. Counted per call, so every call in a batch counts.
 *
 * Counters live in this process: the api runs as one replica
 * (deployment/kubernetes/api/deployment.yaml). More replicas would each
 * allow their own budget; move the counters to Postgres or Redis then.
 */

export interface Budget {
  /** Calls a minute from one client (one IP address). */
  perClient: number;
  /** Calls a minute from everyone together. */
  total: number;
}

const WINDOW_MS = 60_000;
/** Above this many counters, expired ones are swept before a new one is added. */
const SWEEP_AT = 10_000;

interface Window {
  startedAt: number;
  count: number;
}

const windows = new Map<string, Window>();

/** Counts one call of `fn` by `client`, or answers false when either budget for this minute is spent. */
export function spend(fn: string, client: string, budget: Budget, now = Date.now()): boolean {
  const mine = current(`${fn}\u0000${client}`, now);
  const everyone = current(`${fn}\u0000*`, now);
  if (mine.count >= budget.perClient || everyone.count >= budget.total) return false;
  mine.count += 1;
  everyone.count += 1;
  return true;
}

function current(key: string, now: number): Window {
  let window = windows.get(key);
  if (!window || now - window.startedAt >= WINDOW_MS) {
    if (!window && windows.size >= SWEEP_AT) sweep(now);
    window = { startedAt: now, count: 0 };
    windows.set(key, window);
  }
  return window;
}

function sweep(now: number): void {
  for (const [key, window] of windows) if (now - window.startedAt >= WINDOW_MS) windows.delete(key);
}

/** Forgets every count. For tests. */
export function resetBudgets(): void {
  windows.clear();
}
