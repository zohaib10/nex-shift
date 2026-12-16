// Copied from web/src/features/onboarding/hooks/useTimezone.ts — keep the two in step.
import { useQuery } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";
import { useDebouncedValue } from "./useDebouncedValue";

export interface TimezoneResponse {
  timezone: string;
  label: string;
  /** What decided it: the ZIP (exact), else the city, else the state's main timezone. */
  source: "zip" | "city" | "state";
}

/**
 * The timezone a location will get, worked out by the backend the same way
 * it does when saving. The city is debounced so typing doesn't send a
 * request per keystroke; the ZIP is only sent once it's 5 digits.
 */
export function useTimezone(state: string, city = "", zip = "") {
  const isValidState = /^[A-Za-z]{2}$/.test(state);
  const cityKey = useDebouncedValue(city.trim().toLowerCase());
  const zipKey = /^\d{5}$/.test(zip) ? zip : "";
  return useQuery<TimezoneResponse, AxiosError<{ message: string | string[] }>>({
    queryKey: ["timezone", state.toUpperCase(), cityKey, zipKey],
    queryFn: async () => {
      const { data } = await api.get<TimezoneResponse>("/organizations/timezone", {
        params: { state: state.toUpperCase(), ...(cityKey ? { city: cityKey } : {}), ...(zipKey ? { zip: zipKey } : {}) },
      });
      return data;
    },
    // Keep showing the last answer while the city changes.
    placeholderData: (previous) => previous,
    enabled: isValidState,
    // A bad state or a ZIP from another state is a 400; say so at once instead of retrying.
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

/** "Central Time · from ZIP 75201" */
export function timezoneHint(tz: TimezoneResponse | undefined, zip: string): string {
  if (!tz) return "";
  const from = tz.source === "zip" ? `from ZIP ${zip}` : tz.source === "city" ? "from the city" : "from the state";
  return `${tz.label} · ${from}`;
}

/** The backend's reason a state / ZIP combination was rejected, e.g. "ZIP 75201 is in TX, not CA". */
export function timezoneErrorMessage(error: AxiosError<{ message: string | string[] }> | null): string | null {
  const msg = error?.response?.data?.message;
  return (Array.isArray(msg) ? msg[0] : msg) ?? null;
}
