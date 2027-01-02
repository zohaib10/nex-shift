import Link from "next/link";
import { CalendarX } from "lucide-react";

/** Nothing scheduled in the period: say so, and point at where schedules are built. */
export function EmptyPeriod({ what = "scheduling data" }: { what?: string }) {
  return (
    <div className="bg-surf border border-brd rounded-[12px] py-[40px] px-[20px] flex flex-col items-center text-center">
      <CalendarX className="w-[22px] h-[22px] text-tx3 mb-[10px]" aria-hidden="true" />
      <p className="text-[0.88rem] font-[600] text-tx">No {what} in this period</p>
      <p className="text-[0.76rem] text-tx2 mt-[4px] max-w-[360px]">Pick another date range, or build and publish a schedule to see it here.</p>
      <Link href="/dashboard/schedule" className="mt-[12px] text-[0.8rem] font-medium text-acc hover:underline">
        Go to Schedule
      </Link>
    </div>
  );
}
