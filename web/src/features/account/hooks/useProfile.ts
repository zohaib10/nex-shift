import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";
import { saveProfile } from "@/lib/session";
import type { SignupResponse } from "@/features/auth/types";

type ApiError = AxiosError<{ message?: string | string[] }>;
export type Profile = SignupResponse;
export type ProfileUpdate = Partial<Pick<Profile, "firstName" | "lastName" | "phoneNumber">>;

/** The signed-in person's profile, fresh from GET /auth/me (shares the cache with Settings' preferences). */
export function useProfile() {
  return useQuery<Profile, ApiError>({
    queryKey: ["me"],
    queryFn: async () => (await api.get("/auth/me")).data,
    staleTime: 5 * 60_000,
  });
}

/** Save your name and phone (PATCH /auth/me). Refreshes the cached profile shown around the app. */
export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation<Profile, ApiError, ProfileUpdate>({
    mutationFn: async (body) => (await api.patch("/auth/me", body)).data,
    onSuccess: (profile) => {
      qc.setQueryData(["me"], (old: object | undefined) => ({ ...old, ...profile }));
      saveProfile(profile);
    },
  });
}

export function apiMessage(err: ApiError | null, fallback: string): string | null {
  if (!err) return null;
  if (!err.response) return "Can't reach the server. Check your connection.";
  const msg = err.response.data?.message;
  return (Array.isArray(msg) ? msg[0] : msg) || fallback;
}
