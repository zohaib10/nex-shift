/** An on/off switch. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible name. */
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative w-[36px] h-[20px] rounded-full border-none cursor-pointer transition-colors shrink-0 disabled:opacity-60 ${checked ? "bg-acc" : "bg-brd2"}`}
    >
      <span
        className={`absolute top-[2px] left-[2px] w-[16px] h-[16px] rounded-full bg-white shadow transition-transform ${checked ? "translate-x-[16px]" : ""}`}
      />
    </button>
  );
}
