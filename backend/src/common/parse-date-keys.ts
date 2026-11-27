import { BadRequestException } from '@nestjs/common';

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Parses required `?from=&to=` calendar days ("YYYY-MM-DD"), at most 62 days apart. */
export function parseDateKeys(from?: string, to?: string) {
  if (!from || !to || !DATE_KEY.test(from) || !DATE_KEY.test(to)) {
    throw new BadRequestException('from and to must be YYYY-MM-DD');
  }
  if (to < from) throw new BadRequestException('to must not be before from');
  const days =
    (new Date(`${to}T00:00:00Z`).getTime() -
      new Date(`${from}T00:00:00Z`).getTime()) /
    86_400_000;
  if (days > 62)
    throw new BadRequestException('A range can be at most 62 days');
  return { from, to };
}
