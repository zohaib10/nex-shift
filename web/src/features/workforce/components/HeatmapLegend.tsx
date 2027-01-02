import { HEAT_STYLE } from "../utils/heatmap";

const ITEMS = [
  { state: "covered", label: "Covered" },
  { state: "partial", label: "Partly covered" },
  { state: "gap", label: "Gap" },
  { state: "closed", label: "Closed" },
] as const;

export function HeatmapLegend() {
  return (
    <ul className="mt-[12px] flex flex-wrap justify-center gap-x-4 gap-y-1 text-[0.72rem] text-tx2">
      {ITEMS.map((i) => (
        <li key={i.state} className="inline-flex items-center gap-[6px]">
          <span className={`w-[12px] h-[12px] rounded-[3px] ${HEAT_STYLE[i.state]}`} aria-hidden="true" />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
