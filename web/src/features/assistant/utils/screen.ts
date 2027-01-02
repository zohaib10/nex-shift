/** The screen name the backend accepts as a hint (backend ChatDto.screen), from a dashboard path. */
export function screenFromPath(path: string): string {
  const part = path.replace(/^\/dashboard\/?/, "").split("/")[0];
  if (!part) return "home";
  const known = ["schedule", "requests", "availability", "team", "locations", "positions", "settings", "analytics"];
  return known.includes(part) ? part : "other";
}
