"use client";

import * as React from "react";
import { Loader2, Plus } from "lucide-react";
import { DatePicker } from "@/components/ui/DatePicker";
import { apiErrorMessage } from "@/features/team/hooks/useTeam";
import { browserTimeZone, dateKeyIn } from "@/features/schedule/utils/time";
import { useAddUnavailableDate, useRemoveUnavailableDate, type UnavailableDate } from "../hooks/useAvailability";
import { UnavailableDateRow } from "./UnavailableDateRow";

/** Whole days someone can't work, e.g. a holiday or an appointment. */
export function UnavailableDates({ dates }: { dates: UnavailableDate[] }) {
  const today = dateKeyIn(new Date(), browserTimeZone());
  const [date, setDate] = React.useState("");
  const [note, setNote] = React.useState("");
  const add = useAddUnavailableDate();
  const remove = useRemoveUnavailableDate();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!date) return;
    add.mutate({ date, note: note.trim() || undefined }, { onSuccess: () => { setDate(""); setNote(""); } });
  }

  return (
    <section className="bg-surf border border-brd rounded-[14px]">
      <div className="p-[13px_17px] border-b border-brd">
        <div className="text-[0.84rem] font-[600] tracking-[-0.02em] text-tx">Days off</div>
        <div className="text-[0.68rem] text-tx2 mt-[1px]">Specific dates you can&apos;t work, whatever your weekly hours say.</div>
      </div>

      {dates.length === 0 ? (
        <div className="px-[17px] py-[12px] text-[0.78rem] text-tx3">No upcoming days off.</div>
      ) : (
        dates.map((d) => (
          <UnavailableDateRow
            key={d.id}
            date={d}
            removing={remove.isPending && remove.variables?.id === d.id}
            onRemove={() => remove.mutate({ id: d.id })}
          />
        ))
      )}

      <form onSubmit={submit} className="flex flex-wrap items-center gap-[8px] p-[12px_17px] border-t border-brd">
        <div className="w-full sm:w-[210px]"><DatePicker value={date} onChange={setDate} today={today} /></div>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          placeholder="Note (optional)"
          aria-label="Note"
          className="flex-1 min-w-[140px] bg-bg border border-brd2 rounded-[10px] px-[12px] py-[8px] text-[0.86rem] text-tx outline-none focus:border-acc focus:ring-[3px] focus:ring-acc-brd"
        />
        <button
          type="submit"
          disabled={!date || add.isPending}
          className="h-[36px] px-[13px] rounded-[9px] bg-acc text-[#07090E] text-[0.8rem] font-[600] flex items-center gap-[5px] hover:opacity-85 transition-opacity disabled:opacity-50 border-none cursor-pointer"
        >
          {add.isPending ? <Loader2 className="w-[13px] h-[13px] animate-spin" /> : <Plus className="w-[13px] h-[13px]" strokeWidth={2.5} />}
          Add day off
        </button>
        {(add.error || remove.error) && (
          <p className="basis-full text-[0.74rem] text-red-500">{apiErrorMessage(add.error ?? remove.error, "Something went wrong.")}</p>
        )}
      </form>
    </section>
  );
}
