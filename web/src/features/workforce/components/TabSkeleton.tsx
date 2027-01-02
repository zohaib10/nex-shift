/** Placeholder blocks shaped like a tab: four figures, a wide chart, two side by side. */
export function TabSkeleton() {
  const block = "bg-surf border border-brd rounded-[12px] animate-pulse motion-reduce:animate-none";
  return (
    <div className="flex flex-col gap-[12px]" aria-busy="true" aria-label="Loading analytics">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-[12px]">
        {[0, 1, 2, 3].map((i) => <div key={i} className={`${block} h-[108px]`} />)}
      </div>
      <div className={`${block} h-[320px]`} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[12px]">
        <div className={`${block} h-[300px]`} />
        <div className={`${block} h-[300px]`} />
      </div>
    </div>
  );
}
