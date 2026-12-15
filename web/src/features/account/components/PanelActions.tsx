import { Loader2 } from "lucide-react";

/** A SlidePanel footer: Cancel, and a red confirm button that shows progress and can't be pressed twice. */
export function PanelActions({
  confirmLabel,
  onCancel,
  onConfirm,
  canConfirm,
  pending,
}: {
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  canConfirm: boolean;
  pending: boolean;
}) {
  return (
    <div className="p-[14px_18px] border-t border-brd shrink-0 flex gap-[10px]">
      <button
        type="button"
        onClick={onCancel}
        disabled={pending}
        className="flex-1 h-[42px] rounded-[10px] border border-brd2 bg-transparent text-tx2 text-[0.86rem] font-[500] cursor-pointer hover:text-tx disabled:opacity-60"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={!canConfirm || pending}
        aria-busy={pending}
        className="flex-1 h-[42px] rounded-[10px] bg-red-500 text-white text-[0.86rem] font-[600] border-none cursor-pointer flex items-center justify-center gap-[6px] transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {pending ? <Loader2 className="w-[15px] h-[15px] animate-spin" strokeWidth={2} /> : confirmLabel}
      </button>
    </div>
  );
}
