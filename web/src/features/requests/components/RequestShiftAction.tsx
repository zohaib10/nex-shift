"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeftRight } from "lucide-react";
import { SlidePanel } from "@/components/ui/SlidePanel";
import { openRequestOf, type Shift } from "@/features/schedule/hooks/useShifts";
import { REQUEST_STATUS_INFO, REQUEST_TYPE_LABEL } from "../utils/labels";
import { ShiftRequestForm } from "./ShiftRequestForm";

/**
 * Under one of the caller's upcoming shifts: "Request a change", or the
 * request already open on it. Callers show it only for published shifts that haven't started.
 */
export function RequestShiftAction({ orgId, shift, tz }: { orgId: string; shift: Shift; tz: string }) {
  const [open, setOpen] = React.useState(false);
  const [seq, setSeq] = React.useState(0);
  const existing = openRequestOf(shift);

  if (existing) {
    return (
      <div className="flex items-center justify-between gap-[8px] text-[0.72rem]">
        <span className="text-[#FFB000] font-[500]">
          {REQUEST_TYPE_LABEL[existing.type]} requested · {REQUEST_STATUS_INFO[existing.status].label.toLowerCase()}
        </span>
        <Link href="/dashboard/requests" className="text-acc font-[500] no-underline hover:opacity-70 shrink-0">View →</Link>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => { setSeq(seq + 1); setOpen(true); }}
        className="h-[30px] px-[11px] rounded-[8px] border border-brd2 bg-transparent text-[0.74rem] font-[500] text-tx2 flex items-center gap-[6px] hover:text-tx hover:bg-surf2 cursor-pointer transition-colors"
      >
        <ArrowLeftRight className="w-[12px] h-[12px]" strokeWidth={2} />
        Request a change
      </button>
      <SlidePanel open={open} onClose={() => setOpen(false)} title="Request a change">
        {/* A fresh form each time it opens. */}
        {open && <ShiftRequestForm key={seq} orgId={orgId} shift={shift} tz={tz} onDone={() => setOpen(false)} />}
      </SlidePanel>
    </>
  );
}
