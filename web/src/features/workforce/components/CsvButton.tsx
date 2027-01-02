import { Download } from "lucide-react";
import { downloadCsv } from "../utils/csv";

/** Downloads a table as CSV; the rows come from what's already on screen. */
export function CsvButton({ filename, build }: { filename: string; build: () => string }) {
  return (
    <button
      type="button"
      onClick={() => downloadCsv(filename, build())}
      className="inline-flex items-center gap-[5px] h-[28px] px-[10px] rounded-[7px] border border-brd2 text-[0.72rem] font-medium text-tx2 hover:text-tx hover:bg-surf2 bg-transparent cursor-pointer"
    >
      <Download className="w-[13px] h-[13px]" aria-hidden="true" /> CSV
    </button>
  );
}
