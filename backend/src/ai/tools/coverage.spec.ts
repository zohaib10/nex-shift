import { coverageGaps } from './coverage';

const TZ = 'America/New_York';
// Monday 2027-01-04, open 8 AM – 5 PM (13:00–22:00 UTC).
const HOURS = [{ weekday: 0, startMinute: 480, endMinute: 1020 }];
const at = (iso: string) => new Date(iso);
const shift = (start: string, end: string, over: object = {}) => ({
  startsAt: at(start),
  endsAt: at(end),
  status: 'published',
  userId: 'u1',
  noShowAt: null,
  ...over,
});
const range = { from: '2027-01-04', to: '2027-01-10', tz: TZ };

describe('coverageGaps', () => {
  it('is the open time nobody covers, in local hours', () => {
    const gaps = coverageGaps(
      HOURS,
      [shift('2027-01-04T13:00:00Z', '2027-01-04T17:00:00Z')],
      range,
    );
    expect(gaps).toEqual([
      { start: at('2027-01-04T17:00:00Z'), end: at('2027-01-04T22:00:00Z') },
    ]);
  });

  it("doesn't count drafts, open shifts or no-shows as cover", () => {
    const gaps = coverageGaps(
      HOURS,
      [
        shift('2027-01-04T13:00:00Z', '2027-01-04T22:00:00Z', {
          status: 'draft',
        }),
        shift('2027-01-04T13:00:00Z', '2027-01-04T22:00:00Z', { userId: null }),
        shift('2027-01-04T13:00:00Z', '2027-01-04T22:00:00Z', {
          noShowAt: new Date(),
        }),
      ],
      range,
    );
    expect(gaps).toHaveLength(1);
  });

  it('skips gaps under 15 minutes and time before notBefore', () => {
    const gaps = coverageGaps(
      HOURS,
      [
        shift('2027-01-04T13:00:00Z', '2027-01-04T16:50:00Z'),
        shift('2027-01-04T17:00:00Z', '2027-01-04T22:00:00Z'),
      ],
      range,
    );
    expect(gaps).toEqual([]);
    const later = coverageGaps(HOURS, [], {
      ...range,
      notBefore: at('2027-01-04T20:00:00Z'),
    });
    expect(later).toEqual([
      { start: at('2027-01-04T20:00:00Z'), end: at('2027-01-04T22:00:00Z') },
    ]);
  });
});
