import { useMutation } from "@tanstack/react-query";
import { AxiosError } from "axios";
import api from "@/lib/api";

/**
 * Set a new password with the 6-digit code from the reset email (the web
 * uses the link in the same email instead). App only.
 */
export function useResetPasswordWithCode() {
  return useMutation<{ success: boolean }, AxiosError<{ message: string | string[] }>, { email: string; code: string; newPassword: string }>({
    mutationFn: async (body) => (await api.post<{ success: boolean }>("/auth/reset-password/code", body)).data,
  });
}
