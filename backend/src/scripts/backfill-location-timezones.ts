/**
 * One-off: set the timezone of locations created before ZIP codes were
 * required. Those got whatever timezone the browser sent (or none). This
 * works it out again from the city and state, the way the server does now.
 *
 *   npm run backfill:timezones -- --dry-run   # show what would change
 *   npm run backfill:timezones                # apply
 *
 * Locations with a ZIP are skipped: the server already set theirs. Locations
 * with no state can't be resolved; an admin fixes them with "Edit location".
 */
import { PrismaClient } from '@prisma/client';
import { resolveTimezone } from '../locations/timezones';

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const prisma = new PrismaClient();
  try {
    const locations = await prisma.location.findMany({
      where: { zip: null },
      select: { id: true, name: true, city: true, state: true, timezone: true },
      orderBy: { createdAt: 'asc' },
    });

    const unresolved: string[] = [];
    let changed = 0;
    for (const loc of locations) {
      const label = `${loc.name} (${loc.id})`;
      if (!loc.state?.trim()) {
        unresolved.push(`${label}: no state`);
        continue;
      }
      let resolved: ReturnType<typeof resolveTimezone>;
      try {
        resolved = resolveTimezone({ state: loc.state, city: loc.city });
      } catch (err) {
        unresolved.push(`${label}: ${(err as Error).message}`);
        continue;
      }
      if (resolved.timezone === loc.timezone) {
        console.log(`  ok       ${label}: ${loc.timezone}`);
        continue;
      }
      console.log(
        `  ${dryRun ? 'would set' : 'set'} ${label}: ${loc.timezone ?? '(none)'} → ${resolved.timezone} (from ${resolved.source})`,
      );
      changed++;
      if (!dryRun) {
        await prisma.location.update({
          where: { id: loc.id },
          data: { timezone: resolved.timezone },
        });
      }
    }

    console.log(
      `\n${locations.length} without a ZIP, ${changed} ${dryRun ? 'to change' : 'changed'}.`,
    );
    if (unresolved.length) {
      console.log(
        `${unresolved.length} need an address (Edit location in the sidebar):`,
      );
      for (const line of unresolved) console.log(`  ${line}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
