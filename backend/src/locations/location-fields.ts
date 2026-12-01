import type { Prisma } from '@prisma/client';

/** What the API returns for a location, everywhere it returns one. */
export const LOCATION_FIELDS = {
  id: true,
  name: true,
  address: true,
  city: true,
  state: true,
  zip: true,
  timezone: true,
  /** Opening hours; none = not set yet. */
  hours: {
    select: { weekday: true, startMinute: true, endMinute: true },
    orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }],
  },
} satisfies Prisma.LocationSelect;
