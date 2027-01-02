// Sample data for the How it works illustration, not a real location.
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = ["8a", "9a", "10a", "11a", "12p", "1p", "2p", "3p", "4p", "5p"];
// c = covered, p = partly covered, g = gap, x = closed
const ROWS = [
  "cccccccccc",
  "cccccpcccc",
  "ccccccccpc",
  "cccccccccc",
  "ccccpggpgg",
  "cccccpxxxx",
  "xxxxxxxxxx",
];

// Theme tokens, so the colours follow the app's light / dark switch.
const CELL: Record<string, string> = {
  c: "bg-acc/60",
  p: "bg-amb/60",
  g: "bg-red/60",
  x: "bg-surf2",
};

/** A small picture of the Analytics page's coverage map: Friday afternoons stand out. */
export function CoveragePreview() {
  return (
    <figure className="bg-mock border border-brd rounded-[14px] p-4 md:p-[26px] transition-all duration-300 w-full overflow-x-auto shadow-sm">
      <div className="min-w-[420px]">
        <div className="flex justify-between items-center mb-[18px]">
          <div className="font-geist text-[0.83rem] font-[700] tracking-[-0.025em] text-tx">Weekly staffing coverage</div>
          <div className="bg-acc-bg text-acc border border-acc-brd text-[0.6rem] font-semibold py-[3px] px-[9px] rounded-full tracking-[0.06em] uppercase">Sample</div>
        </div>
        <div className="grid grid-cols-[34px_repeat(10,1fr)] gap-[3px]" aria-hidden="true">
          {ROWS.map((row, d) => (
            <div key={DAYS[d]} className="contents">
              <div className="text-[0.6rem] text-tx2 font-medium flex items-center">{DAYS[d]}</div>
              {row.split("").map((c, h) => (
                <div key={h} className={`h-[19px] rounded-[4px] ${CELL[c]}`} />
              ))}
            </div>
          ))}
          <div />
          {HOURS.map((h, i) => (
            <div key={h} className="text-center text-[0.55rem] text-tx3 pt-[4px]">{i % 2 === 0 ? h : ""}</div>
          ))}
        </div>
        <div className="mt-[14px] flex items-start gap-[10px] rounded-[10px] border border-brd bg-surf p-[10px_12px]">
          <span className="mt-[2px] w-[6px] h-[6px] rounded-full bg-acc shrink-0" />
          <p className="text-[0.68rem] text-tx2 leading-[1.5]">
            <span className="font-semibold text-acc">Nia:</span> Friday afternoons have the most coverage gaps. Check who&apos;s available then.
          </p>
        </div>
        <div className="mt-[10px] flex flex-wrap gap-x-3 gap-y-1 text-[0.6rem] text-tx3">
          {[["c", "Covered"], ["p", "Partly covered"], ["g", "Gap"], ["x", "Closed"]].map(([k, l]) => (
            <span key={k} className="inline-flex items-center gap-[5px]"><span className={`w-[9px] h-[9px] rounded-[2px] ${CELL[k]}`} />{l}</span>
          ))}
        </div>
      </div>
      <figcaption className="sr-only">
        Sample coverage map: covered most of the week, with gaps on Friday afternoons and the clinic closed on Sunday.
      </figcaption>
    </figure>
  );
}
