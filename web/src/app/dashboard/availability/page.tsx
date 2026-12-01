"use client";

import { Topbar } from "@/features/dashboard/components/Topbar";
import { AvailabilityEditor } from "@/features/availability/components/AvailabilityEditor";

export default function AvailabilityPage() {
  return (
    <>
      <Topbar title="Availability" subtitle="When you can work" />
      <div className="flex-1 overflow-y-auto p-[14px] md:p-[22px]">
        <AvailabilityEditor />
      </div>
    </>
  );
}
