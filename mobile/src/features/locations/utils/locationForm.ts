/**
 * A location's address form, shared by onboarding's location step and the
 * location editor. Same rules as web's LocationStep / LocationPanel: the full
 * address is required because the backend sets the time zone from the ZIP.
 */
export interface LocationValues {
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
}

export type LocationErrors = Partial<Record<keyof LocationValues, string>>;

export const EMPTY_LOCATION: LocationValues = { name: "", address: "", city: "", state: "", zip: "" };

/** Placeholder addresses, as on the web: Berkeley for the first location (sign-up), San Francisco for adding one later. */
export const EXAMPLE_ADDRESS = {
  firstLocation: { city: "Berkeley", state: "CA", zip: "94704" },
  addLocation: { city: "San Francisco", state: "CA", zip: "94103" },
} as const;
export type ExampleAddress = (typeof EXAMPLE_ADDRESS)[keyof typeof EXAMPLE_ADDRESS];

/** `timezoneProblem`: the backend's reason the state / ZIP don't fit (e.g. "ZIP 75201 is in TX, not CA"). */
export function validateLocation(v: LocationValues, timezoneProblem: string | null): LocationErrors {
  const e: LocationErrors = {};
  if (!v.name.trim()) e.name = "Location name is required";
  if (!v.address.trim()) e.address = "Street address is required";
  if (!v.city.trim()) e.city = "City is required";
  if (!/^[A-Za-z]{2}$/.test(v.state)) e.state = "Enter the 2-letter state, e.g. TX";
  else if (!/^\d{5}$/.test(v.zip)) e.zip = "Enter a 5-digit ZIP";
  else if (timezoneProblem) e.zip = timezoneProblem;
  return e;
}

/** The body POST / PATCH /organizations/:orgId/locations expects. */
export function locationBody(v: LocationValues) {
  return { name: v.name.trim(), address: v.address.trim(), city: v.city.trim(), state: v.state.toUpperCase(), zip: v.zip };
}
