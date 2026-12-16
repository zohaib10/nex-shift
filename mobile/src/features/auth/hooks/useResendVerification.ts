// Copied from web/src/features/auth/hooks/useVerifyEmail.ts (useResendVerification) — keep the two in step.
// Checking the code itself is AuthContext.verifyEmail on mobile: it also signs in.
import { useMutation } from "@tanstack/react-query";
import { AxiosError } from "axios";
import api from "@/lib/api";

export function useResendVerification() {
  return useMutation<{ success: boolean }, AxiosError<{ message: string }>, { email: string }>({
    mutationFn: async ({ email }) => {
      const { data } = await api.post<{ success: boolean }>("/auth/resend-verification", { email });
      return data;
    },
  });
}
