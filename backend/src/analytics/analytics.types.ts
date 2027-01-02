/**
 * Response shapes of the analytics routes (mirrored in the web's
 * features/analytics/hooks/useAnalytics.ts). Hours are rounded to one
 * decimal, rates to one decimal of a percent; `null` means "can't be
 * calculated" (no opening hours, nothing to divide by), never zero.
 */

/** Local calendar days, inclusive. */
export interface DayRange {
  from: string;
  to: string;
}

export type Granularity = 'day' | 'week';

export interface ScopeLocationView {
  id: string;
  name: string;
  hasHours: boolean;
}

export interface AnalyticsMeta {
  range: DayRange;
  previous: DayRange;
  granularity: Granularity;
  locations: ScopeLocationView[];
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

export interface ShiftBreakdown {
  assigned: number;
  draft: number;
  open: number;
  cancelled: number;
  total: number;
}

export interface Insight {
  key: string;
  text: string;
}

export interface OverviewResponse extends AnalyticsMeta {
  kpis: {
    scheduledHours: {
      value: number;
      previous: number;
      changePct: number | null;
    };
    coverage: {
      value: number | null;
      previous: number | null;
      changePts: number | null;
      coveredHours: number;
      operatingHours: number;
    };
    unassigned: { value: number; previous: number; change: number | null };
    noShowRate: {
      value: number | null;
      previous: number | null;
      changePts: number | null;
      noShows: number;
      eligible: number;
    };
  };
  hoursOverTime: {
    from: string;
    to: string;
    previousFrom: string;
    previousTo: string;
    current: number;
    previous: number;
  }[];
  breakdown: ShiftBreakdown;
  hoursByPosition: PositionHours[];
  heatmap: HeatCell[];
  insights: Insight[];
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

export interface ConflictRow {
  shiftId: string;
  locationId: string;
  location: string;
  person: string;
  /** Local day and time, as people read them. */
  day: string;
  time: string;
}

export interface SchedulingResponse extends AnalyticsMeta {
  counts: {
    total: number;
    published: number;
    draft: number;
    open: number;
    cancelled: number;
  };
  locationRows: LocationRow[];
  hoursByPosition: PositionHours[];
  heatmap: HeatCell[];
  /** Assigned shifts in the next 14 days that fall outside the person's availability. */
  conflicts: { items: ConflictRow[]; total: number; from: string; to: string };
}

export interface PersonRow {
  id: string;
  name: string;
  positions: string[];
  locations: string[];
  shifts: number;
  hours: number;
  noShows: number;
  /** Weeks (Mon–Sun) touching the range with more than the threshold scheduled. */
  overtimeWeeks: number;
  deleted: boolean;
}

export interface TeamResponse extends AnalyticsMeta {
  thresholdHours: number;
  kpis: {
    members: number;
    scheduledPeople: number;
    avgHours: number | null;
    overtimePeople: number;
  };
  people: PersonRow[];
  /** People by average scheduled hours per week in the range. */
  distribution: { label: string; count: number }[];
  hoursByPosition: PositionHours[];
}

export const REQUEST_TYPES_ORDER = ['time_off', 'time_change', 'swap'] as const;
export type RequestTypeKey = (typeof REQUEST_TYPES_ORDER)[number];

export interface RequestsResponse extends AnalyticsMeta {
  kpis: {
    total: number;
    pending: number;
    approvalRate: number | null;
    decided: number;
    avgDecisionHours: number | null;
  };
  volume: ({ from: string; to: string } & Record<RequestTypeKey, number>)[];
  byType: Record<RequestTypeKey, number>;
  byStatus: Record<string, number>;
  decisionByType: {
    type: RequestTypeKey;
    avgHours: number | null;
    count: number;
  }[];
}
