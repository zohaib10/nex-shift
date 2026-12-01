// Copied from web/src/features/requests/hooks/useShiftRequests.ts — keep the two in step.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";
import type { Position } from "@/features/positions/hooks/usePositions";

/** Mirrors backend/src/shifts/shift-request.ts. */
export type ShiftRequestType = "time_off" | "time_change" | "swap";
export type ShiftRequestStatus = "awaiting_coworker" | "pending" | "approved" | "denied" | "declined" | "cancelled";

/** Still waiting on someone. */
export const OPEN_REQUEST_STATUSES: ShiftRequestStatus[] = ["awaiting_coworker", "pending"];

interface Person {
  id: string;
  firstName: string;
  lastName: string;
}

/** A shift as a request shows it. */
export interface RequestShift {
  id: string;
  locationId: string;
  userId: string | null;
  positionId: string | null;
  startsAt: string;
  endsAt: string;
  status: string;
  position: Position | null;
  user: Person | null;
}

export interface ShiftRequest {
  id: string;
  locationId: string;
  type: ShiftRequestType;
  status: ShiftRequestStatus;
  reason: string | null;
  /** time_change: the times asked for. */
  proposedStartsAt: string | null;
  proposedEndsAt: string | null;
  coworkerRespondedAt: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
  requester: Person;
  /** swap: the coworker. */
  targetUser: Person | null;
  decidedBy: Person | null;
  shift: RequestShift;
  /** swap: the coworker's shift the requester would take. */
  targetShift: RequestShift | null;
}

export interface SwapOption {
  shift: RequestShift;
  /** The requester isn't available for the coworker's shift. */
  youUnavailable: boolean;
  /** The coworker isn't available for the requester's shift. */
  theyUnavailable: boolean;
}

export type NewShiftRequest =
  | { shiftId: string; type: "time_off"; reason?: string }
  | { shiftId: string; type: "time_change"; reason?: string; startsAt: string; endsAt: string }
  | { shiftId: string; type: "swap"; reason?: string; targetShiftId: string };

type ApiError = AxiosError<{ message: string | string[] }>;

/**
 * Requests the caller made or is asked to swap into, plus every request that
 * reached a manager at the locations they manage.
 */
export function useShiftRequests(orgId: string | null, locationId: string | null = null) {
  return useQuery<ShiftRequest[], ApiError>({
    queryKey: ["shift-requests", orgId, locationId],
    queryFn: async () =>
      (await api.get(`/organizations/${orgId}/shift-requests`, { params: locationId ? { locationId } : {} })).data,
    enabled: !!orgId,
    refetchInterval: 60_000,
  });
}

/** Coworkers' shifts the caller could trade this shift for. */
export function useSwapOptions(orgId: string | null, shiftId: string | null) {
  return useQuery<SwapOption[], ApiError>({
    queryKey: ["swap-options", orgId, shiftId],
    queryFn: async () => (await api.get(`/organizations/${orgId}/shifts/${shiftId}/swap-options`)).data,
    enabled: !!orgId && !!shiftId,
  });
}

/** Requests change shifts (and shifts carry their open requests), so refresh both. */
function useInvalidate(orgId: string | null) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["shift-requests", orgId] }),
      qc.invalidateQueries({ queryKey: ["shifts", orgId] }),
      qc.invalidateQueries({ queryKey: ["swap-options", orgId] }),
    ]);
}

export function useCreateShiftRequest(orgId: string | null) {
  const invalidate = useInvalidate(orgId);
  return useMutation<ShiftRequest, ApiError, NewShiftRequest>({
    mutationFn: async (body) => (await api.post(`/organizations/${orgId}/shift-requests`, body)).data,
    onSuccess: invalidate,
  });
}

/** The coworker agrees to a swap or turns it down. */
export function useRespondToSwap(orgId: string | null) {
  const invalidate = useInvalidate(orgId);
  return useMutation<ShiftRequest, ApiError, { requestId: string; accept: boolean }>({
    mutationFn: async ({ requestId, accept }) =>
      (await api.post(`/organizations/${orgId}/shift-requests/${requestId}/respond`, { accept })).data,
    onSuccess: invalidate,
  });
}

/** A manager approves or denies. */
export function useDecideShiftRequest(orgId: string | null) {
  const invalidate = useInvalidate(orgId);
  return useMutation<ShiftRequest, ApiError, { requestId: string; approve: boolean; note?: string }>({
    mutationFn: async ({ requestId, ...body }) =>
      (await api.post(`/organizations/${orgId}/shift-requests/${requestId}/decide`, body)).data,
    onSuccess: invalidate,
  });
}

export function useCancelShiftRequest(orgId: string | null) {
  const invalidate = useInvalidate(orgId);
  return useMutation<ShiftRequest, ApiError, { requestId: string }>({
    mutationFn: async ({ requestId }) => (await api.post(`/organizations/${orgId}/shift-requests/${requestId}/cancel`)).data,
    onSuccess: invalidate,
  });
}
