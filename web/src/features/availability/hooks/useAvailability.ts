import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";

/** weekday: 0 = Monday … 6 = Sunday. Minutes from midnight; endMinute may be 1440. */
export interface AvailabilityWindow {
  weekday: number;
  startMinute: number;
  endMinute: number;
}

export interface UnavailableDate {
  id: string;
  /** "YYYY-MM-DD" */
  date: string;
  note: string | null;
}

export interface Availability {
  /** False until they first save: treated as available any time. */
  isSet: boolean;
  windows: AvailabilityWindow[];
  unavailableDates: UnavailableDate[];
}

type ApiError = AxiosError<{ message: string | string[] }>;

export function useMyAvailability() {
  return useQuery<Availability, ApiError>({
    queryKey: ["availability", "me"],
    queryFn: async () => (await api.get("/availability")).data,
  });
}

/** Managers' views of availability go stale when anyone edits theirs. */
function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["availability"] });
}

export function useSetWeeklyAvailability() {
  const invalidate = useInvalidate();
  return useMutation<Availability, ApiError, AvailabilityWindow[]>({
    mutationFn: async (windows) => (await api.put("/availability/weekly", { windows })).data,
    onSuccess: invalidate,
  });
}

export function useAddUnavailableDate() {
  const invalidate = useInvalidate();
  return useMutation<UnavailableDate, ApiError, { date: string; note?: string }>({
    mutationFn: async (body) => (await api.post("/availability/dates", body)).data,
    onSuccess: invalidate,
  });
}

export function useRemoveUnavailableDate() {
  const invalidate = useInvalidate();
  return useMutation<{ success: boolean }, ApiError, { id: string }>({
    mutationFn: async ({ id }) => (await api.delete(`/availability/dates/${id}`)).data,
    onSuccess: invalidate,
  });
}
