import type { PrismaService } from '../prisma/prisma.service';

/**
 * Checks shared by editing shifts and approving requests. Plain functions
 * over Prisma so ShiftsService and ShiftRequestsService don't depend on each other.
 */

/** Another live shift of `userId` overlapping [startsAt, endsAt), ignoring `excludeIds`. */
export function findOverlap(
  prisma: PrismaService,
  s: {
    orgId: string;
    userId: string;
    startsAt: Date;
    endsAt: Date;
    excludeIds?: string[];
  },
) {
  return prisma.shift.findFirst({
    where: {
      orgId: s.orgId,
      userId: s.userId,
      status: { not: 'cancelled' },
      startsAt: { lt: s.endsAt },
      endsAt: { gt: s.startsAt },
      ...(s.excludeIds?.length ? { id: { notIn: s.excludeIds } } : {}),
    },
  });
}

/** Whether someone is set up for a position. A shift with no position takes anyone. */
export async function isQualified(
  prisma: PrismaService,
  positionId: string | null,
  userId: string,
): Promise<boolean> {
  if (!positionId) return true;
  const row = await prisma.memberPosition.findUnique({
    where: { positionId_userId: { positionId, userId } },
  });
  return !!row;
}
