"use client";

import * as React from "react";
import { Check, Loader2, Plus, X } from "lucide-react";
import { apiErrorMessage } from "@/features/team/hooks/useTeam";
import { useCreatePosition, type Position } from "../hooks/usePositions";

/**
 * "+ New position" at the end of a position picker: type a name, and it's
 * created for the organization (owners and admins; the colour is assigned)
 * and handed back so the picker can select it, without leaving the panel.
 */
export function NewPositionChip({ orgId, onCreated }: { orgId: string; onCreated: (position: Position) => void }) {
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const create = useCreatePosition(orgId);

  function submit() {
    const value = name.trim();
    if (!value || create.isPending) return;
    create.mutate(
      { name: value },
      {
        onSuccess: (position) => {
          onCreated(position);
          setName("");
          setOpen(false);
        },
      },
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-[5px] text-[0.76rem] font-[600] px-[10px] py-[5px] rounded-[7px] border border-dashed border-brd2 text-tx2 hover:text-tx hover:border-tx3 cursor-pointer transition-colors"
      >
        <Plus className="w-[11px] h-[11px]" strokeWidth={3} />
        New position
      </button>
    );
  }

  return (
    <div className="w-full">
      <div className="flex items-center gap-[6px]">
        <input
          type="text"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            // Inside a form panel: Enter adds the position, never submits the panel.
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
            if (e.key === "Escape") {
              e.stopPropagation();
              setOpen(false);
              setName("");
            }
          }}
          placeholder="Position name, e.g. Charge Nurse"
          maxLength={40}
          aria-label="New position name"
          className="flex-1 min-w-0 bg-bg border border-brd2 rounded-[8px] px-[10px] py-[6px] text-[0.8rem] text-tx outline-none focus:border-acc focus:ring-[3px] focus:ring-acc-brd"
        />
        <button
          type="button"
          onClick={submit}
          disabled={create.isPending || !name.trim()}
          aria-label="Add position"
          className="h-[31px] px-[10px] rounded-[8px] bg-acc text-[#07090E] text-[0.76rem] font-[600] flex items-center gap-[4px] disabled:opacity-50 cursor-pointer shrink-0"
        >
          {create.isPending ? <Loader2 className="w-[12px] h-[12px] animate-spin" /> : <Check className="w-[12px] h-[12px]" strokeWidth={3} />}
          Add
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setName("");
            create.reset();
          }}
          aria-label="Cancel"
          className="h-[31px] w-[31px] rounded-[8px] border border-brd2 text-tx3 hover:text-tx flex items-center justify-center cursor-pointer shrink-0"
        >
          <X className="w-[13px] h-[13px]" />
        </button>
      </div>
      {create.error && (
        <p className="mt-[5px] text-[0.72rem] text-red-500">{apiErrorMessage(create.error, "Couldn't add the position.")}</p>
      )}
    </div>
  );
}
