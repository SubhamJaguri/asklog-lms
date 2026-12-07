/**
 * Request budgets for functions anyone may call: how many calls a minute one
 * client, and everyone together, may make to one function, so anonymous
 * load on an expensive read (search) always leaves room for the rest of the
 * api. Counted per call, so every call in a batch counts.
 *
 * Counters live in this process: the api runs as one replica
 * (deployment/kubernetes/api/deployment.yaml). More replicas would each
 * allow their own budget; move the counters to Postgres or Redis then.
 *
 * The limiter's own cost is bounded: the shared budget is checked before
 * any per-client counter is made, so a refused call adds nothing, and the
 * per-client counters are capped, the oldest dropped first.
 */

export interface Budget {
  /** Calls a minute from one client (one IP address). */
  perClient: number;
  /** Calls a minute from everyone together. */
  total: number;
}

const WINDOW_MS = 60_000;
/** Most per-client counters kept; past it the oldest go. A dropped client starts a fresh minute. */
export const MAX_CLIENT_COUNTERS = 50_000;

interface Window {
  startedAt: number;
  count: number;
}

/** One per function: everyone's calls this minute. */
const totals = new Map<string, Window>();
/** One per function and client, oldest first (a counter is re-inserted when its minute restarts). */
const clients = new Map<string, Window>();

/** Counts one call of `fn` by `client`, or answers false when either budget for this minute is spent. */
export function spend(fn: string, client: string, budget: Budget, now = Date.now()): boolean {
  const everyone = fresh(totals, fn, now);
  if (everyone && everyone.count >= budget.total) return false;

  const key = `${fn}\u0000${client}`;
  const mine = fresh(clients, key, now);
  if (mine && mine.count >= budget.perClient) return false;

  if (everyone) everyone.count += 1;
  else totals.set(fn, { startedAt: now, count: 1 });
  if (mine) mine.count += 1;
  else {
    while (clients.size >= MAX_CLIENT_COUNTERS) clients.delete(clients.keys().next().value!);
    clients.set(key, { startedAt: now, count: 1 });
  }
  return true;
}

/** The key's counter for the current minute, or undefined (and an expired one removed). */
function fresh(map: Map<string, Window>, key: string, now: number): Window | undefined {
  const window = map.get(key);
  if (window && now - window.startedAt >= WINDOW_MS) {
    map.delete(key);
    return undefined;
  }
  return window;
}

/** How many per-client counters are kept. For tests. */
export function clientCounters(): number {
  return clients.size;
}

/** Forgets every count. For tests. */
export function resetBudgets(): void {
  totals.clear();
  clients.clear();
}
