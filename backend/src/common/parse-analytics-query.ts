import { BadRequestException } from '@nestjs/common';
import { parseDateKeys } from './parse-date-keys';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `?from=&to=&locationId=&positionId=` for the analytics routes: local days
 * at most `maxDays` apart, an optional location id, and a position id or
 * `none` (shifts without a position). Access to both is checked by the service.
 */
export function parseAnalyticsQuery(
  q: { from?: string; to?: string; locationId?: string; positionId?: string },
  maxDays: number,
) {
  const range = parseDateKeys(q.from, q.to, maxDays);
  if (q.locationId && !UUID.test(q.locationId)) {
    throw new BadRequestException('locationId must be a location id');
  }
  if (q.positionId && q.positionId !== 'none' && !UUID.test(q.positionId)) {
    throw new BadRequestException('positionId must be a position id or none');
  }
  return {
    range,
    locationId: q.locationId || undefined,
    positionId: q.positionId || undefined,
  };
}
