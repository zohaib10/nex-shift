import {
  isOrgAdmin,
  type LocationRole,
  type OrgRole,
} from '../organizations/roles';

/**
 * How much a person could see when an AI message was written, saved on each
 * message (ai_messages.access_role). The assistant's answers can repeat what
 * its tools returned, so history written with more access than the person has
 * now (an admin made a member, a manager made staff) is kept in the database
 * but never sent to the model again.
 *
 *   none    — no organization in scope: general help only
 *   staff   — their own shifts, availability and requests
 *   manager — also the schedule, team and requests of locations they manage
 *   admin   — also the whole organization's members
 *   owner   — same data as admin; ranked above it so history from before an
 *             ownership transfer isn't replayed to the new admin either
 */
export const AI_ACCESS_ROLES = [
  'none',
  'staff',
  'manager',
  'admin',
  'owner',
] as const;
export type AiAccessRole = (typeof AI_ACCESS_ROLES)[number];

const rank = (role: AiAccessRole) => AI_ACCESS_ROLES.indexOf(role);

/**
 * The person's access in a conversation's scope. In an organization-wide
 * conversation (no location), a member who manages any location gets the
 * manager tools for those locations' requests, so they rank as manager.
 */
export function aiAccessRole(scope: {
  orgRole: OrgRole | null;
  locationRole: LocationRole | null;
  hasLocation: boolean;
  managesAnyLocation: boolean;
}): AiAccessRole {
  const { orgRole, locationRole, hasLocation, managesAnyLocation } = scope;
  if (!orgRole) return 'none';
  if (isOrgAdmin(orgRole)) return orgRole;
  if (hasLocation) return locationRole === 'manager' ? 'manager' : 'staff';
  return managesAnyLocation ? 'manager' : 'staff';
}

/** Roles whose messages someone with `current` access may have replayed. */
export function rolesVisibleTo(current: AiAccessRole): AiAccessRole[] {
  return AI_ACCESS_ROLES.filter((r) => rank(r) <= rank(current));
}

export function atLeast(current: AiAccessRole, needed: AiAccessRole) {
  return rank(current) >= rank(needed);
}

/**
 * In an organization-wide conversation, what a non-admin member could see
 * depends on which locations they work at, not only on their rank: a manager
 * of two locations who loses one keeps the manager rank. So each message also
 * stores its access scope, one "<locationId>:<manager|staff>" entry per
 * location they belonged to when it was written, and is replayed only while
 * they still have every one of them (a manager entry needs manager there
 * still; a staff entry is covered by either role). Admins and owners, and
 * location-scoped conversations, store an empty scope: rank and the
 * conversation's own location check cover them.
 */
export const scopeEntry = (locationId: string, role: LocationRole) =>
  `${locationId}:${role}`;

export function scopeCovers(current: string[], written: string[]): boolean {
  const now = new Set(current);
  return written.every((entry) => {
    if (now.has(entry)) return true;
    const [locationId, role] = entry.split(':');
    return role === 'staff' && now.has(scopeEntry(locationId, 'manager'));
  });
}
