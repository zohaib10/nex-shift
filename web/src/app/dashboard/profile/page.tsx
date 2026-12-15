"use client";

import { Suspense } from "react";
import { FullPageSpinner } from "@/components/FullPageSpinner";
import { Topbar } from "@/features/dashboard/components/Topbar";
import { AccountView } from "@/features/account/components/AccountView";

export default function ProfilePage() {
  return (
    <>
      <Topbar title="Profile" />
      <div className="flex-1 overflow-y-auto p-[14px] md:p-[22px]">
        <Suspense fallback={<FullPageSpinner />}>
          <AccountView />
        </Suspense>
      </div>
    </>
  );
}
