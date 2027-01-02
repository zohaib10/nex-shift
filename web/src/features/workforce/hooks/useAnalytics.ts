import { keepPreviousData, useQuery } from "@tanstack/react-query";
import api from "@/lib/api";

/**
 * The Analytics page's data: one request per tab, the same shapes as the
 * backend's analytics/analytics.types.ts. Hours are rounded to 0.1; `null`
 * means a figure can't be worked out (no opening hours, nothing to divide by).
 */

export type AnalyticsTab = "overview" | "scheduling" | "team" | "requests";

export interface DayRange {
  from: string;
  to: string;
}

export interface AnalyticsFilters {
  range: DayRange;
  /** null = every location the person manages. */
  locationId: string | null;
  /** A position id, "none" (no position) or null (all). */
  positionId: string | null;
}

interface Meta {
  range: DayRange;
  previous: DayRange;
  granularity: "day" | "week";
  locations: { id: string; name: string; hasHours: boolean }[];
  positionId: string | null;
}

export interface HeatCell {
  weekday: number;
  hour: number;
  eligibleMinutes: number;
  coveredMinutes: number;
}

export interface PositionHours {
  id: string | null;
  name: string;
  hours: number;
}

export interface OverviewData extends Meta {
  kpis: {
    scheduledHours: { value: number; previous: number; changePct: number | null };
    coverage: { value: number | null; previous: number | null; changePts: number | null; coveredHours: number; operatingHours: number };
    unassigned: { value: number; previous: number; change: number | null };
    noShowRate: { value: number | null; previous: number | null; changePts: number | null; noShows: number; eligible: number };
  };
  hoursOverTime: { from: string; to: string; previousFrom: string; previousTo: string; current: number; previous: number }[];
  breakdown: { assigned: number; draft: number; open: number; cancelled: number; total: number };
  hoursByPosition: PositionHours[];
  heatmap: HeatCell[];
  insights: { key: string; text: string }[];
}

export interface LocationRow {
  id: string;
  name: string;
  scheduledHours: number;
  shifts: number;
  unassigned: number;
  coverage: number | null;
  uncoveredHours: number | null;
}

export interface SchedulingData extends Meta {
  counts: { total: number; published: number; draft: number; open: number; cancelled: number };
  locationRows: LocationRow[];
  hoursByPosition: PositionHours[];
  heatmap: HeatCell[];
  conflicts: {
    items: { shiftId: string; locationId: string; location: string; person: string; day: string; time: string }[];
    total: number;
    from: string;
    to: string;
  };
}

export interface PersonRow {
  id: string;
  name: string;
  positions: string[];
  locations: string[];
  shifts: number;
  hours: number;
  noShows: number;
  overtimeWeeks: number;
  deleted: boolean;
}

export interface TeamData extends Meta {
  thresholdHours: number;
  kpis: { members: number; scheduledPeople: number; avgHours: number | null; overtimePeople: number };
  people: PersonRow[];
  distribution: { label: string; count: number }[];
  hoursByPosition: PositionHours[];
}

export type RequestType = "time_off" | "time_change" | "swap";

export interface RequestsData extends Meta {
  kpis: { total: number; pending: number; approvalRate: number | null; decided: number; avgDecisionHours: number | null };
  volume: ({ from: string; to: string } & Record<RequestType, number>)[];
  byType: Record<RequestType, number>;
  byStatus: Record<string, number>;
  decisionByType: { type: RequestType; avgHours: number | null; count: number }[];
}

interface TabData {
  overview: OverviewData;
  scheduling: SchedulingData;
  team: TeamData;
  requests: RequestsData;
}

/** One tab's figures for the filters. Keeps the last ones on screen while new filters load. */
export function useAnalytics<T extends AnalyticsTab>(orgId: string | null, tab: T, f: AnalyticsFilters) {
  return useQuery<TabData[T]>({
    queryKey: ["analytics", orgId, tab, f.range.from, f.range.to, f.locationId, f.positionId],
    enabled: !!orgId,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    queryFn: async () =>
      (
        await api.get(`/organizations/${orgId}/analytics/${tab}`, {
          params: {
            from: f.range.from,
            to: f.range.to,
            ...(f.locationId ? { locationId: f.locationId } : {}),
            ...(f.positionId ? { positionId: f.positionId } : {}),
          },
        })
      ).data,
  });
}
