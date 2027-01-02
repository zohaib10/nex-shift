import { ArrowDown, ArrowUp } from "lucide-react";

/** A table header that sorts by its column; announces the order to screen readers. */
export function SortHeader<K extends string>({
  col,
  sort,
  onSort,
}: {
  col: { key: K; label: string; numeric: boolean };
  sort: { key: K; desc: boolean };
  onSort: (k: K) => void;
}) {
  const active = sort.key === col.key;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"}
      className={`font-[500] py-[8px] px-[4px] ${col.numeric ? "text-right" : "text-left"}`}
    >
      <button
        type="button"
        onClick={() => onSort(col.key)}
        className={`inline-flex items-center gap-[3px] bg-transparent border-0 p-0 cursor-pointer ${active ? "text-tx" : "text-tx3 hover:text-tx2"}`}
      >
        {col.label}
        {active && (sort.desc ? <ArrowDown className="w-[12px] h-[12px]" aria-hidden="true" /> : <ArrowUp className="w-[12px] h-[12px]" aria-hidden="true" />)}
      </button>
    </th>
  );
}
