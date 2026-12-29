// Copied from web/src/features/assistant/types.ts — keep them in step.
// Shapes of the backend's /ai endpoints (backend/src/ai/).

export type ActionStatus = "pending" | "executing" | "succeeded" | "failed" | "cancelled" | "expired";

/** A change the assistant proposed: shown with Confirm / Cancel while pending. */
export interface AssistantAction {
  id: string;
  summary: string;
  status: ActionStatus;
  expiresAt: string;
  resultMessage?: string;
  /** Set once a "create organization" change succeeds: switch to it. */
  createdOrganizationId?: string | null;
}

export interface AssistantMessage {
  id: string;
  role: "user" | "assistant";
  /** null when `hidden`: written with access the person no longer has. */
  content: string | null;
  hidden?: boolean;
  action: AssistantAction | null;
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
}

/** What the person is waiting on. Never the model's reasoning. */
export type ChatPhase =
  | "idle"
  | "connecting"
  | "thinking"
  | "retrieving"
  | "preparing_action"
  | "responding"
  | "executing"
  | "failed";

/** One line of POST /ai/chat/stream. */
export type StreamEvent =
  | { type: "status"; state: Exclude<ChatPhase, "idle" | "connecting" | "failed"> }
  | { type: "delta"; text: string }
  | { type: "done"; conversationId: string; message: string; action?: AssistantAction }
  | { type: "error"; code: string; message: string };

export interface AssistantScope {
  orgId?: string;
  locationId?: string;
}

export interface GuideStep {
  key: string;
  title: string;
  done: boolean;
  prompt: string;
}

export interface Suggestion {
  key: string;
  message: string;
  prompt: string;
}

export interface PendingInvitation {
  id: string;
  /** For the existing invite page (/invite?token=…). Only ever the person's own. */
  token: string;
  organization: string;
  locations: string[];
  role: string;
  expiresAt: string;
}

export interface AssistantTips {
  /** The person hid the guide (a preference, on every device). */
  dismissed: boolean;
  /** No organization and the welcome not answered yet: show it. */
  welcome: boolean;
  intent: "manage" | "join" | "explore" | null;
  invitations: PendingInvitation[];
  guide: { kind: "owner" | "employee"; steps: GuideStep[] } | null;
  /** The first unfinished step. */
  next: GuideStep | null;
  suggestions: Suggestion[];
}
