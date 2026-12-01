import { BadRequestException } from '@nestjs/common';
import tzLookup from '@photostructure/tz-lookup';
import * as zipcodes from 'zipcodes';

/** IANA timezone and display label for each US state and territory. */
export const STATE_TIMEZONES: Record<
  string,
  { timezone: string; label: string }
> = {
  AL: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  AK: { timezone: 'America/Anchorage', label: 'Alaska Time (AKT)' },
  AZ: { timezone: 'America/Phoenix', label: 'Mountain Standard Time (MST)' },
  AR: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  CA: { timezone: 'America/Los_Angeles', label: 'Pacific Time (PT)' },
  CO: { timezone: 'America/Denver', label: 'Mountain Time (MT)' },
  CT: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  DE: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  FL: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  GA: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  HI: { timezone: 'Pacific/Honolulu', label: 'Hawaii Time (HT)' },
  ID: { timezone: 'America/Boise', label: 'Mountain Time (MT)' },
  IL: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  IN: { timezone: 'America/Indiana/Indianapolis', label: 'Eastern Time (ET)' },
  IA: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  KS: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  KY: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  LA: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  ME: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  MD: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  MA: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  MI: { timezone: 'America/Detroit', label: 'Eastern Time (ET)' },
  MN: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  MS: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  MO: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  MT: { timezone: 'America/Denver', label: 'Mountain Time (MT)' },
  NE: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  NV: { timezone: 'America/Los_Angeles', label: 'Pacific Time (PT)' },
  NH: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  NJ: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  NM: { timezone: 'America/Denver', label: 'Mountain Time (MT)' },
  NY: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  NC: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  ND: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  OH: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  OK: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  OR: { timezone: 'America/Los_Angeles', label: 'Pacific Time (PT)' },
  PA: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  RI: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  SC: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  SD: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  TN: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  TX: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  UT: { timezone: 'America/Denver', label: 'Mountain Time (MT)' },
  VT: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  VA: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  WA: { timezone: 'America/Los_Angeles', label: 'Pacific Time (PT)' },
  WV: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  WI: { timezone: 'America/Chicago', label: 'Central Time (CT)' },
  WY: { timezone: 'America/Denver', label: 'Mountain Time (MT)' },
  DC: { timezone: 'America/New_York', label: 'Eastern Time (ET)' },
  PR: { timezone: 'America/Puerto_Rico', label: 'Atlantic Time (AT)' },
  GU: { timezone: 'Pacific/Guam', label: 'Chamorro Time (ChST)' },
};

export type TimezoneSource = 'zip' | 'city' | 'state';

/**
 * "Central Time" for zones with daylight saving. Zones without it (Arizona,
 * Hawaii, Puerto Rico) keep "Standard", e.g. "Mountain Standard Time".
 */
function labelFor(timezone: string): string {
  const nameOn = (month: number) =>
    new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      timeZoneName: 'long',
    })
      .formatToParts(new Date(Date.UTC(2026, month, 15)))
      .find((p) => p.type === 'timeZoneName')?.value ?? timezone;
  const winter = nameOn(0);
  return nameOn(6) === winter
    ? winter
    : winter.replace(' Standard Time', ' Time');
}

/**
 * A location's timezone. Shift times, availability and emails all depend on
 * it, so the server decides it rather than trusting the client:
 *   1. the ZIP's coordinates (zipcodes) → the timezone there (tz-lookup);
 *      exact even in states that span two timezones
 *   2. no ZIP match: the city and state, the same way
 *   3. else the state's main timezone
 * A ZIP in a different state from the one given is rejected as a typo.
 */
export function resolveTimezone({
  state,
  city,
  zip,
}: {
  state: string;
  city?: string | null;
  zip?: string | null;
}): { timezone: string; label: string; source: TimezoneSource } {
  const code = state.toUpperCase();
  const entry = STATE_TIMEZONES[code];
  if (!entry) {
    throw new BadRequestException(`"${state}" isn't a US state code we know`);
  }

  const fromPlace = (
    place: { latitude: number; longitude: number },
    source: TimezoneSource,
  ) => {
    const timezone = tzLookup(place.latitude, place.longitude);
    return { timezone, label: labelFor(timezone), source };
  };

  if (zip) {
    const place = zipcodes.lookup(zip);
    if (place && place.state !== code) {
      throw new BadRequestException(
        `ZIP ${zip} is in ${place.state}, not ${code}`,
      );
    }
    if (place) return fromPlace(place, 'zip');
  }
  if (city?.trim()) {
    const place = zipcodes.lookupByName(city.trim(), code)[0];
    if (place) return fromPlace(place, 'city');
  }
  return {
    timezone: entry.timezone,
    label: labelFor(entry.timezone),
    source: 'state',
  };
}
