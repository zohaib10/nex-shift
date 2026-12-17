import type { JsonObject } from './transaction-event';

/**
 * The metadata keys the apps may send with an activity event, and what each
 * may hold. Anything else is dropped, so free text, ids of other people or
 * personal data can't ride along.
 */
const ALLOWED: Record<string, 'name' | 'count' | 'flag' | 'date'> = {
  screen: 'name',
  previousScreen: 'name',
  tab: 'name',
  feature: 'name',
  view: 'name',
  filterType: 'name',
  filterValue: 'name',
  theme: 'name',
  from: 'date',
  to: 'date',
  resultCount: 'count',
  durationMs: 'count',
  reason: 'name',
};

/** A route or screen name, a feature key… short and plain. */
const NAME = /^[A-Za-z0-9_\-/.:[\] ]{1,80}$/;
const DATE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/;

/** The allowlisted part of an app's metadata. */
export function cleanActivityMetadata(
  raw: Record<string, unknown> | undefined,
): JsonObject | undefined {
  if (!raw) return undefined;
  const out: JsonObject = {};
  for (const [key, kind] of Object.entries(ALLOWED)) {
    const v = raw[key];
    if (v === undefined || v === null) continue;
    if (kind === 'name' && typeof v === 'string' && NAME.test(v)) out[key] = v;
    if (kind === 'date' && typeof v === 'string' && DATE.test(v)) out[key] = v;
    if (
      kind === 'count' &&
      typeof v === 'number' &&
      Number.isFinite(v) &&
      v >= 0 &&
      v < 1e9
    )
      out[key] = Math.round(v);
    if (kind === 'flag' && typeof v === 'boolean') out[key] = v;
  }
  return Object.keys(out).length ? out : undefined;
}
