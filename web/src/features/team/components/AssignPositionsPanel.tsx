"use client";

import * as React from "react";
import { Check, Loader2 } from "lucide-react";
import { SlidePanel } from "@/components/ui/SlidePanel";
import { AddPositionForm } from "@/features/positions/components/AddPositionForm";
import { PositionPicker } from "@/features/positions/components/PositionPicker";
import { usePositions } from "@/features/positions/hooks/usePositions";
import { apiErrorMessage, useUpdateMember, type TeamMember } from "../hooks/useTeam";

/**
 * Give positions to the workers who have none, all in one place, from the
 * dashboard's positions reminder. Only positions change; access stays as it is.
 */
export function AssignPositionsPanel({
  open,
  onClose,
  orgId,
  members,
}: {
  open: boolean;
  onClose: () => void;
  orgId: string;
  /** Workers with no position when the panel opened. */
  members: TeamMember[];
}) {
  const { data: positions = [], isLoading } = usePositions(orgId);
  const update = useUpdateMember(orgId);
  const [picked, setPicked] = React.useState<Record<string, string[]>>({});
  // Fixed while open, so a row doesn't vanish when the team list refetches after a save.
  const [rows, setRows] = React.useState<TeamMember[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setRows(members);
    setPicked({});
    setError(null);
    // Only when it opens; `members` changes as saves land.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const changed = rows.filter((m) => picked[m.userId]?.length);

  function toggle(userId: string, positionId: string) {
    setPicked((prev) => {
      const cur = prev[userId] ?? [];
      return { ...prev, [userId]: cur.includes(positionId) ? cur.filter((p) => p !== positionId) : [...cur, positionId] };
    });
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    const results = await Promise.allSettled(
      changed.map((m) => update.mutateAsync({ userId: m.userId, positionIds: picked[m.userId] }))
    );
    setSaving(false);
    const failed = results.flatMap((r, i) => (r.status === "rejected" ? [{ member: changed[i], reason: r.reason }] : []));
    if (failed.length === 0) {
      onClose();
      return;
    }
    // Keep only the ones that didn't save, so a retry doesn't redo the rest.
    const failedIds = new Set(failed.map((f) => f.member.userId));
    setRows((prev) => prev.filter((m) => failedIds.has(m.userId) || !picked[m.userId]?.length));
    setError(
      `${failed.length === 1 ? "1 person" : `${failed.length} people`} couldn't be saved. ` +
        apiErrorMessage(failed[0].reason as Parameters<typeof apiErrorMessage>[0], "Please try again.")
    );
  }

  return (
    <SlidePanel open={open} onClose={onClose} title="Assign positions">
      <div className="flex-1 overflow-y-auto p-[18px]">
        <p className="text-[0.78rem] text-tx2 leading-[1.55] mb-[14px]">
          Pick what each person can work. Shifts that need a position are only matched to people who have it.
        </p>

        {!isLoading && positions.length === 0 && (
          <div className="mb-[16px] rounded-[10px] border border-brd overflow-hidden">
            <p className="text-[0.78rem] text-tx2 p-[12px_17px] m-0">
              Your organization has no positions yet. Add the ones you use, then assign them below.
            </p>
            <AddPositionForm orgId={orgId} />
          </div>
        )}

        {rows.map((m) => {
          const name = `${m.firstName} ${m.lastName}`.trim() || m.email;
          const where = m.locations.map((l) => l.name).join(", ");
          return (
            <div key={m.userId} className="py-[13px] border-t border-brd first:border-none">
              <div className="text-[0.86rem] font-[600] text-tx">{name}</div>
              <div className="text-[0.72rem] text-tx3 mb-[8px] truncate">{where ? `${m.email} · ${where}` : m.email}</div>
              <PositionPicker
                label={null}
                positions={positions}
                selected={picked[m.userId] ?? []}
                onToggle={(id) => toggle(m.userId, id)}
                createIn={orgId}
              />
            </div>
          );
        })}

        {rows.length === 0 && <p className="text-[0.8rem] text-tx3">Everyone has a position.</p>}
      </div>

      <div className="p-[14px_18px] border-t border-brd shrink-0">
        {error && <p className="text-[0.76rem] text-red-500 mb-[8px]">{error}</p>}
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || changed.length === 0}
          className="w-full h-[42px] rounded-[10px] bg-acc text-[#07090E] text-[0.88rem] font-[600] flex items-center justify-center gap-[6px] hover:opacity-85 transition-opacity disabled:opacity-60 cursor-pointer border-none"
        >
          {saving ? (
            <Loader2 className="w-[15px] h-[15px] animate-spin" strokeWidth={2} />
          ) : (
            <>
              <Check className="w-[14px] h-[14px]" strokeWidth={2.5} />
              {changed.length > 1 ? `Save for ${changed.length} people` : "Save"}
            </>
          )}
        </button>
      </div>
    </SlidePanel>
  );
}
