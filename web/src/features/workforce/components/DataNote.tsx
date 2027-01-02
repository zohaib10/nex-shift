/** The footnote under every tab: what the figures are and aren't. */
export function DataNote({ children }: { children?: React.ReactNode }) {
  return (
    <p className="text-[0.7rem] text-tx3 leading-[1.6]">
      Figures come from shifts, opening hours and requests as they’re stored now: past opening hours, assignments and
      statuses aren’t kept, so earlier periods use today’s opening hours. Hours are scheduled hours, not hours worked, and
      no-shows are only those a manager recorded. {children}
    </p>
  );
}
