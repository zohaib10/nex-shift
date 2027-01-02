import { BadRequestException } from '@nestjs/common';

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Parses required `?from=&to=` calendar days ("YYYY-MM-DD"), at most `maxDays` (62) apart. */
export function parseDateKeys(from?: string, to?: string, maxDays = 62) {
  if (!from || !to || !DATE_KEY.test(from) || !DATE_KEY.test(to)) {
    throw new BadRequestException('from and to must be YYYY-MM-DD');
  }
  if (to < from) throw new BadRequestException('to must not be before from');
  const days =
    (new Date(`${to}T00:00:00Z`).getTime() -
      new Date(`${from}T00:00:00Z`).getTime()) /
    86_400_000;
  if (Number.isNaN(days)) {
    throw new BadRequestException('from and to must be real days');
  }
  if (days > maxDays)
    throw new BadRequestException(`A range can be at most ${maxDays} days`);
  return { from, to };
}
