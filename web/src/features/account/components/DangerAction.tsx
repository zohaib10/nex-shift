/** One row in a DangerZone: what it does, and the button that starts it. */
export function DangerAction({
  label,
  description,
  action,
  onClick,
  disabled = false,
}: {
  label: string;
  description: string;
  action: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-[10px] p-[13px_17px]">
      <div className="flex-1 min-w-0">
        <div className="text-[0.8rem] font-[600] text-tx">{label}</div>
        <div className="text-[0.7rem] text-tx2 mt-[2px]">{description}</div>
      </div>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="shrink-0 h-[34px] px-[14px] rounded-[8px] border border-red-500/40 bg-transparent text-red-500 text-[0.78rem] font-[600] cursor-pointer transition-colors hover:bg-red-500/10 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {action}
      </button>
    </div>
  );
}
