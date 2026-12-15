/** "Type X to confirm": the destructive button stays disabled until the text matches. */
export function ConfirmTextField({
  expected,
  value,
  onChange,
  disabled = false,
}: {
  expected: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const wrong = value.length > 0 && value !== expected;
  return (
    <label className="block">
      <span className="block text-[0.75rem] text-tx2 mb-[6px]">
        Type <strong className="text-tx font-[600] select-all">{expected}</strong> to confirm
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-invalid={wrong}
        className={`w-full h-[40px] px-[12px] rounded-[9px] bg-bg border text-[0.85rem] text-tx outline-none transition-colors ${wrong ? "border-red-500/60" : "border-brd2 focus:border-acc"}`}
      />
    </label>
  );
}
