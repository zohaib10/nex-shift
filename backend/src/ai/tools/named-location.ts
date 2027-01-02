import { aiAccessRole } from '../ai-access';
import { pickOne, visibleLocations } from '../actions/resolve';
import type { AiToolContext } from './tool-context';
import type { AiToolDeps } from './tool-deps';

/**
 * In an organization-wide chat, a location the person named, with the same
 * access a chat at that location would have: found among the locations they
 * can see in the conversation's organization (never by id from the model),
 * then checked with `assertCanAccessLocation`. Ambiguous or unknown names are
 * errors the model must ask about.
 */
export async function namedLocationContext(
  deps: AiToolDeps,
  ctx: { userId: string; orgId: string },
  name: string,
): Promise<AiToolContext & { locationName: string }> {
  const locations = await visibleLocations(deps, {
    ...ctx,
    locationId: null,
    orgRole: null,
    accessRole: 'none',
    timezone: 'UTC',
  });
  const picked = pickOne(locations, (l) => l.name, name, {
    noun: 'location',
    where: 'that you can see in this organization',
  });
  const scoped = await deps.access.assertCanAccessLocation(
    ctx.orgId,
    picked.id,
    ctx.userId,
  );
  return Object.freeze({
    userId: ctx.userId,
    orgId: ctx.orgId,
    locationId: scoped.location.id,
    locationName: scoped.location.name,
    orgRole: scoped.orgRole,
    accessRole: aiAccessRole({
      orgRole: scoped.orgRole,
      locationRole: scoped.locationRole,
      hasLocation: true,
      managesAnyLocation: false,
    }),
    timezone: scoped.location.timezone || 'UTC',
  });
}

/** A stand-in location id, only to ask which tools a location chat would have. Never queried. */
export const PROBE_LOCATION = '00000000-0000-0000-0000-000000000000';
