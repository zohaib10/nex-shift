const HIGHLIGHTS = [
  { n: "Web + phone", l: "iPhone and Android app included" },
  { n: "No double-booking", l: "Overlaps caught before they're saved" },
  { n: "Coverage at a glance", l: "See which hours nobody is scheduled for" },
  { n: "Nia", l: "An assistant that asks before it acts" },
];

/** Four true facts under the hero. No invented numbers. */
export function HighlightsBand() {
  return (
    <div className="rev grid grid-cols-2 lg:grid-cols-4 border-y border-brd bg-surf transition-all duration-300 relative z-10">
      {HIGHLIGHTS.map((h) => (
        <div key={h.n} className="py-6 md:py-[30px] px-3 text-center border-b border-r lg:border-b-0 border-brd [&:nth-child(2)]:border-r-0 [&:nth-child(4)]:border-r-0 lg:[&:nth-child(2)]:border-r lg:[&:nth-child(2)]:border-b-0 [&:nth-child(3)]:border-b-0 [&:nth-child(4)]:border-b-0">
          <div className="font-geist text-[1.15rem] md:text-[1.45rem] font-[800] tracking-[-0.035em] text-acc leading-[1.1]">{h.n}</div>
          <div className="text-[0.75rem] md:text-[0.79rem] text-tx2 mt-2 md:mt-[6px] font-normal transition-colors duration-300">{h.l}</div>
        </div>
      ))}
    </div>
  );
}
