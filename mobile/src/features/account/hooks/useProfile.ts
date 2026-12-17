// Mirrors web/src/features/account/hooks/useProfile.ts (useUpdateProfile); the app keeps the profile in AuthContext.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import api, { type ApiError } from "@/lib/api";
import { useAuth, type Profile } from "@/context/AuthContext";

export type ProfileUpdate = { firstName?: string; lastName?: string; phoneNumber?: string };

/** Save your name and phone (PATCH /auth/me), then show them everywhere. */
export function useUpdateProfile() {
  const qc = useQueryClient();
  const { replaceProfile } = useAuth();
  return useMutation<Profile, ApiError, ProfileUpdate>({
    mutationFn: async (body) => (await api.patch("/auth/me", body)).data,
    onSuccess: (profile) => {
      replaceProfile(profile);
      qc.setQueryData(["me"], (old: object | undefined) => (old ? { ...old, ...profile } : old));
    },
  });
}
