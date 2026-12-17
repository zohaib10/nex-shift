import type { Logger } from '@nestjs/common';
import { currentRequest } from './request-context';

/**
 * Security-relevant events (account deletion, ownership changes), logged as
 * one structured object each so Better Stack can filter on fields. The shape
 * is the contract for the planned Kafka audit stream: publish the same
 * object there later, keyed by correlationId.
 *
 * Ids and outcomes only: never tokens, emails, names or request bodies.
 */
export type AuditEventName =
  | 'account.deletion_requested'
  | 'account.deletion_blocked'
  | 'account.deletion_started'
  | 'account.apple_revoked'
  | 'account.apple_revocation_skipped'
  | 'account.auth_user_deleted'
  | 'account.deletion_completed'
  | 'account.deletion_failed'
  | 'organization.ownership_transferred'
  | 'organization.deleted';

export interface AuditEvent {
  event: AuditEventName;
  /** Ties together every event of one operation (and its retries' log lines). */
  correlationId: string;
  /**
   * The HTTP request that caused it, filled in automatically when there is
   * one (not for scheduled retries): links the operation to that request's
   * other log lines and its client.
   */
  requestId?: string;
  /** The account the event is about. */
  userId: string;
  /** Who did it, when not the account itself. */
  actorId?: string;
  orgId?: string;
  /** Short machine-readable cause, e.g. owns_organizations, apple_api_error. */
  reason?: string;
  /** Small counts or flags, e.g. { shiftsOpened: 3 }. No personal data. */
  detail?: Record<string, string | number | boolean>;
}

const FAILURES: AuditEventName[] = ['account.deletion_failed'];
const WARNINGS: AuditEventName[] = [
  'account.deletion_blocked',
  'account.apple_revocation_skipped',
];

export function audit(logger: Logger, e: AuditEvent) {
  const req = currentRequest();
  const entry = {
    audit: true,
    at: new Date().toISOString(),
    ...(req ? { requestId: req.requestId, client: req.client } : {}),
    ...e,
  };
  if (FAILURES.includes(e.event)) logger.error(entry);
  else if (WARNINGS.includes(e.event)) logger.warn(entry);
  else logger.log(entry);
}
