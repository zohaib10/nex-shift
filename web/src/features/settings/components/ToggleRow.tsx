import { Switch } from "@/components/ui/Switch";

/** A labelled on/off switch. */
export function ToggleRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-[12px] px-[17px] py-[12px] border-t border-brd first:border-none">
      <span className="flex-1 min-w-0">
        <span className="block text-[0.84rem] font-[600] text-tx">{label}</span>
        <span className="block text-[0.72rem] text-tx3">{hint}</span>
      </span>
      <Switch label={label} checked={checked} disabled={disabled} onChange={onChange} />
    </div>
  );
}
