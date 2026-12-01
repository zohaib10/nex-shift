import { AlertTriangle, Pencil } from "lucide-react";

export function LocationRow({
  label,
  count,
  active,
  onClick,
  onEdit,
  needsAddress = false,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
  /** Shown to admins: opens the edit panel. */
  onEdit?: () => void;
  /** No timezone yet, so its times fall back to the viewer's. Admins get a nudge to add the address. */
  needsAddress?: boolean;
}) {
  return (
    <div
      onClick={onClick}
      className={`group flex items-center gap-[7px] px-[9px] py-[6px] rounded-[7px] cursor-pointer transition-colors duration-150 ${active ? "bg-acc-bg" : "hover:bg-surf2"}`}
    >
      <div className={`w-[5px] h-[5px] rounded-full shrink-0 transition-colors duration-150 ${active ? "bg-acc" : "bg-brd2"}`} />
      <span className={`text-[0.78rem] flex-1 truncate transition-colors duration-150 ${active ? "font-[600] text-tx" : "font-[500] text-tx2"}`}>
        {label}
      </span>
      {needsAddress && (
        <span title="No time zone yet: add this location's address" className="shrink-0 flex">
          <AlertTriangle className="w-[11px] h-[11px] text-[#FFB000]" strokeWidth={2.5} />
        </span>
      )}
      {onEdit ? (
        <>
          <span className="text-[0.62rem] shrink-0 text-tx3 group-hover:hidden [@media(hover:none)]:hidden">{count}</span>
          <button
            type="button"
            aria-label={`Edit ${label}`}
            title="Edit location"
            onClick={(e) => { e.stopPropagation(); onEdit(); }}
            className="hidden group-hover:flex [@media(hover:none)]:flex shrink-0 items-center justify-center w-[16px] h-[16px] rounded-[4px] border-none bg-transparent cursor-pointer text-tx3 hover:text-acc"
          >
            <Pencil className="w-[10px] h-[10px]" strokeWidth={2.5} />
          </button>
        </>
      ) : (
        <span className="text-[0.62rem] shrink-0 text-tx3">{count}</span>
      )}
    </div>
  );
}
