import * as React from "react";
import { pendingInviteToken } from "@/lib/session";
import { useInviteDetails, type InviteDetails } from "./useInvite";

/**
 * The invite someone opened before signing up or logging in, if it can still
 * be accepted. The auth forms use it to fill in the invited email: accepting
 * only works from an account with that email.
 */
export function usePendingInvite(): InviteDetails | null {
  // localStorage is only readable after mount.
  const [token, setToken] = React.useState<string | null>(null);
  React.useEffect(() => setToken(pendingInviteToken()), []);
  const { data } = useInviteDetails(token);
  return data && !data.invalid ? data : null;
}
