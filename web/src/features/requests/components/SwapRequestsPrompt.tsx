"use client";

import { ArrowLeftRight } from "lucide-react";
import { SetupPrompt } from "@/components/SetupPrompt";
import { useMe } from "@/features/settings/hooks/usePreferences";
import { useShiftRequests } from "../hooks/useShiftRequests";
import { personName } from "../utils/labels";

/** On the dashboard while a coworker is waiting for the caller to answer a swap. Goes once they answer. */
export function SwapRequestsPrompt({ orgId }: { orgId: string | null }) {
  const { data: me } = useMe();
  const { data: requests = [] } = useShiftRequests(orgId);
  const waiting = requests.filter((r) => r.status === "awaiting_coworker" && r.targetUser?.id === me?.id);
  if (waiting.length === 0) return null;

  return (
    <SetupPrompt icon={ArrowLeftRight} title={waiting.length === 1 ? `${personName(waiting[0].requester)} wants to swap a shift with you` : `${waiting.length} coworkers want to swap shifts with you`} action={{ label: "Answer", href: "/dashboard/requests" }}>
      Agree or decline. If you agree, a manager still has to approve it.
    </SetupPrompt>
  );
}
