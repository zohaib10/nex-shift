import { OPEN_REQUEST_STATUSES } from '../shifts/shift-request';
import { rate, round1 } from './analytics-calc';
import {
  REQUEST_TYPES_ORDER,
  type RequestTypeKey,
  type RequestsResponse,
} from './analytics.types';

/**
 * Shift request figures for requests created in the range. Approval rate is
 * approved / (approved + denied): requests still open, withdrawn
 * (cancelled) or turned down by the coworker (declined) never reached a
 * manager's decision. Decision time runs from creation to `decidedAt`, which
 * only a manager's approve or deny sets; for swaps it includes the wait for
 * the coworker.
 */

export interface CalcRequest {
  type: string;
  status: string;
  createdAt: Date;
  decidedAt: Date | null;
}

const isType = (t: string): t is RequestTypeKey =>
  (REQUEST_TYPES_ORDER as readonly string[]).includes(t);

const zeroTypes = (): Record<RequestTypeKey, number> => ({
  time_off: 0,
  time_change: 0,
  swap: 0,
});

export function requestStats(
  requests: CalcRequest[],
): Pick<RequestsResponse, 'kpis' | 'byType' | 'byStatus' | 'decisionByType'> {
  const byType = zeroTypes();
  const byStatus: Record<string, number> = {};
  const decide = new Map<RequestTypeKey, number[]>();
  let approved = 0;
  let denied = 0;
  for (const r of requests) {
    if (isType(r.type)) byType[r.type]++;
    byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    if (r.status === 'approved') approved++;
    if (r.status === 'denied') denied++;
    if (
      (r.status === 'approved' || r.status === 'denied') &&
      r.decidedAt &&
      isType(r.type)
    ) {
      const list = decide.get(r.type) ?? [];
      list.push(r.decidedAt.getTime() - r.createdAt.getTime());
      decide.set(r.type, list);
    }
  }
  const all = [...decide.values()].flat();
  const avgHours = (ms: number[]) =>
    ms.length
      ? round1(ms.reduce((a, b) => a + b, 0) / ms.length / 3_600_000)
      : null;
  return {
    kpis: {
      total: requests.length,
      pending: requests.filter((r) =>
        (OPEN_REQUEST_STATUSES as readonly string[]).includes(r.status),
      ).length,
      approvalRate: rate(approved, approved + denied),
      decided: approved + denied,
      avgDecisionHours: avgHours(all),
    },
    byType,
    byStatus,
    decisionByType: REQUEST_TYPES_ORDER.map((type) => ({
      type,
      avgHours: avgHours(decide.get(type) ?? []),
      count: decide.get(type)?.length ?? 0,
    })),
  };
}

export { zeroTypes, isType };
