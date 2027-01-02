import type { Tool } from 'ai';
import type { AiAction } from '@prisma/client';
import { z } from 'zod';
import type { OrgRole } from '../../organizations/roles';
import type { AiAccessRole } from '../ai-access';
import type { AiToolDeps } from '../tools/tool-deps';
import { namedLocationContext } from '../tools/named-location';
import { aiTool, type ToolOutput } from '../tools/tool-context';

/**
 * Who a change is for, built by the server from the verified conversation,
 * like AiToolContext but also for conversations with no organization
 * (creating one, your own availability).
 */
export interface ActionContext {
  readonly userId: string;
  readonly orgId: string | null;
  readonly locationId: string | null;
  readonly orgRole: OrgRole | null;
  readonly accessRole: AiAccessRole;
  readonly timezone: string;
}

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

/** What a change will do, worked out before the person is asked. */
export interface Prepared<ARGS> {
  /** The exact arguments it will run with: ids and instants, no names. */
  args: ARGS;
  /** One or two sentences, read to the person beside Confirm / Cancel. */
  summary: string;
}

/** What a confirmed change did. */
export interface Executed {
  /** Ids and counts, stored on the action. */
  result: { [k: string]: Json };
  /** What changed, in words: the assistant's reply once it's done. */
  message: string;
}

/**
 * A change the assistant can propose. The model calls it as a tool, which
 * only runs `prepare`: check access, resolve names to ids, describe the
 * change. Nothing is written until the person confirms (AiActionsService),
 * which checks `available` and access again and runs `execute` with the
 * stored `args`, through the same domain service and access check as the
 * REST endpoint. Method syntax keeps definitions assignable to AnyAction.
 */
export interface ActionDef<
  IN extends z.ZodType<Record<string, unknown>>,
  ARGS extends z.ZodType<Record<string, unknown>>,
> {
  name: string;
  /** A few words, for the catalog in propose_change's description. */
  description: string;
  /** Its details' fields, `?` for optional: "shiftId, person". */
  usage: string;
  /** Offered to this person in this conversation; checked again on confirm. */
  available(ctx: ActionContext): boolean;
  input: IN;
  args: ARGS;
  prepare(
    deps: AiToolDeps,
    ctx: ActionContext,
    input: z.infer<IN>,
  ): Promise<Prepared<z.infer<ARGS>>>;
  execute(
    deps: AiToolDeps,
    ctx: ActionContext,
    args: z.infer<ARGS>,
  ): Promise<Executed>;
  /**
   * A change to offer as soon as this one succeeds (publishing the drafts
   * it made). The server prepares it like any proposal (same access checks)
   * and saves it pending; the person still confirms it. `ask` ends the done
   * message when it's offered, `otherwise` when it can't be.
   */
  followUp?(
    ctx: ActionContext,
    args: z.infer<ARGS>,
    done: Executed,
  ): FollowUp | null;
}

export interface FollowUp {
  change: string;
  input: Record<string, unknown>;
  ask: string;
  otherwise: string;
}

export type AnyAction = ActionDef<
  z.ZodType<Record<string, unknown>>,
  z.ZodType<Record<string, unknown>>
>;

export const defineAction = <
  IN extends z.ZodType<Record<string, unknown>>,
  ARGS extends z.ZodType<Record<string, unknown>>,
>(
  def: ActionDef<IN, ARGS>,
): AnyAction => def;

/** A change the model proposed in this chat, saved pending with the answer. */
export interface ActionProposal {
  kind: string;
  args: Record<string, unknown>;
  summary: string;
  /** In an organization-wide chat, the location a change was made for (named by the person). */
  locationId?: string;
}

/** Collects this chat's proposal: one per turn, so "yes" has one meaning. */
export class ProposalBox {
  proposal: ActionProposal | null = null;
}

/**
 * The one tool the model sees for changes: which change, and its details.
 * One tool with a short catalog rather than a tool per change keeps every
 * model call small (Groq's free tier counts tool schemas against a tight
 * per-minute token budget). The details are validated with the change's own
 * Zod schema; a mistake comes back as a short error the model can fix. It
 * can only propose: the result says nothing changed and the person must
 * confirm.
 */
export function changeTool(
  deps: AiToolDeps,
  ctx: ActionContext,
  defs: AnyAction[],
  box: ProposalBox,
  /** Organization-wide chats: changes made at a location the person names. */
  atLocation: AnyAction[] = [],
): Tool {
  const all = [...defs, ...atLocation];
  const byName = new Map(all.map((d) => [d.name, d]));
  const needsLocation = new Set(atLocation.map((d) => d.name));
  const names = all.map((d) => d.name) as [string, ...string[]];
  const catalog = all
    .map(
      (d) =>
        `${d.name}(${needsLocation.has(d.name) ? 'location, ' : ''}${d.usage}): ${d.description}`,
    )
    .join('\n');
  return aiTool(ctx, 'propose_change', {
    description: `Propose ONE change; nothing happens until the person confirms. Times HH:MM 24h local, days YYYY-MM-DD (convert what people say; never ask them for a format), people/positions/locations by name, shiftId/requestId from other tools. ? = optional.${atLocation.length ? ' "location" = the location name, top-level beside details.' : ''}\n${catalog}`,
    inputSchema: z.object({
      change: z.enum(names),
      ...(atLocation.length ? { location: z.string().min(1).optional() } : {}),
      details: z.record(z.string(), z.unknown()).default({}),
    }),
    execute: async (input): Promise<ToolOutput> => {
      const { change, details } = input;
      const location = (input as { location?: string }).location;
      const def = byName.get(change);
      if (!def) return { error: 'That change isn’t available here.' };
      if (box.proposal) {
        return {
          error:
            'One change at a time: describe the change already proposed and let the person confirm or cancel it first.',
        };
      }
      const parsed = def.input.safeParse(details);
      if (!parsed.success) {
        return {
          error: `Details for ${change} are incomplete or invalid: ${parsed.error.issues
            .slice(0, 5)
            .map((i) => `${i.path.join('.') || 'details'}: ${i.message}`)
            .join(
              '; ',
            )}. Expected: ${def.usage}. Ask the person for anything missing.`,
        };
      }
      let at: ActionContext = ctx;
      if (needsLocation.has(change)) {
        if (!location || !ctx.orgId) {
          return {
            error:
              'Which location is this for? Ask the person, then pass its name as location.',
          };
        }
        const named = await namedLocationContext(
          deps,
          { userId: ctx.userId, orgId: ctx.orgId },
          location,
        );
        if (!def.available(named)) {
          return {
            error: `You can’t make that change at ${named.locationName}: only its managers and admins can.`,
          };
        }
        at = named;
      }
      const prepared = await def.prepare(deps, at, parsed.data);
      // Checked here too, so a bad prepare can't store args execute would reject.
      const args = def.args.parse(prepared.args);
      box.proposal = {
        kind: def.name,
        args,
        summary: prepared.summary,
        ...(at !== ctx && at.locationId ? { locationId: at.locationId } : {}),
      };
      return {
        status: 'awaiting_confirmation',
        summary: prepared.summary,
        note: 'Nothing has changed yet. Tell the person exactly what will change and ask them to confirm (the Confirm button, or by saying yes) or cancel.',
      };
    },
  });
}

export type ActionStatus =
  'pending' | 'executing' | 'succeeded' | 'failed' | 'cancelled' | 'expired';

/**
 * A proposed change as the apps see it: enough to render Confirm / Cancel and
 * the outcome. Never the tool name or arguments.
 */
export function actionView(a: AiAction) {
  const expired = a.status === 'pending' && a.expiresAt <= new Date();
  return {
    id: a.id,
    summary: a.summary,
    status: (expired ? 'expired' : a.status) as ActionStatus,
    expiresAt: a.expiresAt,
    ...(a.resultMessage ? { resultMessage: a.resultMessage } : {}),
    // A new organization: the apps switch to it (in a new conversation).
    ...(a.kind === 'create_organization' && a.status === 'succeeded'
      ? {
          createdOrganizationId:
            (a.result as { organizationId?: string } | null)?.organizationId ??
            null,
        }
      : {}),
  };
}
export type ActionView = ReturnType<typeof actionView>;
