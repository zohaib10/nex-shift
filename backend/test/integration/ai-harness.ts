import type { ToolSet } from 'ai';
import type { z } from 'zod';
import type { EmailService } from '../../src/email/email.service';
import { AvailabilityService } from '../../src/availability/availability.service';
import { InvitesService } from '../../src/invites/invites.service';
import { LocationsService } from '../../src/locations/locations.service';
import { MembersService } from '../../src/members/members.service';
import { OrgAccessService } from '../../src/organizations/org-access.service';
import { OrganizationsService } from '../../src/organizations/organizations.service';
import { PositionsService } from '../../src/positions/positions.service';
import { ShiftRequestsService } from '../../src/shifts/shift-requests.service';
import { ShiftsService } from '../../src/shifts/shifts.service';
import { ProposalBox, type ActionContext } from '../../src/ai/actions/action';
import { AiActionsService } from '../../src/ai/actions/ai-actions.service';
import { AiConversationService } from '../../src/ai/ai-conversation.service';
import { AiTipsService } from '../../src/ai/ai-tips.service';
import { AiToolsService } from '../../src/ai/ai-tools.service';
import { AnalyticsService } from '../../src/analytics/analytics.service';
import { makeServices } from './harness';

/**
 * The assistant's real services on real Postgres, wired by hand like the
 * rest of the harness (the model itself is never called: tests invoke the
 * tools it would call). Email and push are faked by makeServices.
 */
export function makeAiServices() {
  const base = makeServices();
  const { db, events, notifications, email } = base;
  const access = new OrgAccessService(db);
  const availability = new AvailabilityService(db, events);
  const requests = new ShiftRequestsService(
    db,
    access,
    availability,
    notifications,
    events,
  );
  const shifts = new ShiftsService(
    db,
    access,
    availability,
    notifications,
    requests,
    events,
  );
  const tools = new AiToolsService(
    db,
    access,
    new OrganizationsService(db, access, events),
    shifts,
    requests,
    availability,
    new MembersService(db, access, events),
    new PositionsService(db, events),
    new LocationsService(db, events),
    new InvitesService(db, email as unknown as EmailService, access, events),
    new AnalyticsService(db, access),
  );
  const conversations = new AiConversationService(db, access);
  const actions = new AiActionsService(db, conversations, tools, events);
  const tips = new AiTipsService(db, access, conversations);
  return {
    ...base,
    access,
    shifts,
    requests,
    tools,
    conversations,
    actions,
    tips,
  };
}

export type AiServices = ReturnType<typeof makeAiServices>;

/** The changes propose_change offers in this chat. */
export function offeredChanges(tools: ToolSet): string[] {
  const schema = tools.propose_change?.inputSchema as
    z.ZodObject<{ change: z.ZodEnum }> | undefined;
  return schema ? (schema.shape.change.options as string[]) : [];
}

/** Calls a tool the way the SDK would; a change's name goes through propose_change. */
export const runTool = async (
  tools: ToolSet,
  name: string,
  input: object,
): Promise<Record<string, unknown>> => {
  const direct = tools[name];
  const t = direct ?? tools.propose_change;
  const args = direct ? input : { change: name, details: input };
  if (!t?.execute) throw new Error(`tool ${name} not offered`);
  return (await t.execute(args, {
    toolCallId: 't',
    messages: [],
  } as never)) as Record<string, unknown>;
};

/**
 * One turn of a chat with the given access, as AiService runs it: prepare
 * the conversation, build the tools, let the "model" call one tool, save the
 * turn with whatever it proposed.
 */
export async function turn(
  s: AiServices,
  userId: string,
  scope: { orgId?: string; locationId?: string; conversationId?: string },
  tool: { name: string; input: object } | null,
) {
  const conversation = await s.conversations.prepare(userId, {
    message: 'please',
    ...scope,
  });
  const box = new ProposalBox();
  const ctx: ActionContext = {
    userId,
    orgId: conversation.orgId,
    locationId: conversation.locationId,
    orgRole: conversation.access.orgRole,
    accessRole: conversation.access.accessRole,
    timezone: conversation.access.timezone,
  };
  const tools = s.tools.forChat(ctx, box);
  const output = tool ? await runTool(tools, tool.name, tool.input) : null;
  const saved = await s.conversations.saveTurn(userId, conversation, {
    userMessage: 'please',
    assistantMessage: box.proposal?.summary ?? 'ok',
    proposal: box.proposal,
  });
  return { conversation, tools, output, saved, proposal: box.proposal };
}
