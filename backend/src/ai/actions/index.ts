import type { AnyAction } from './action';
import { employeeActions } from './employee.actions';
import { organizationActions } from './organization.actions';
import { scheduleActions } from './schedule.actions';

/**
 * Every change the assistant can propose. Deliberately absent: deleting an
 * account or organization, transferring ownership, removing members,
 * billing and promo codes, marking no-shows.
 */
export const ACTIONS: AnyAction[] = [
  ...scheduleActions,
  ...organizationActions,
  ...employeeActions,
];

export const ACTIONS_BY_NAME = new Map(ACTIONS.map((a) => [a.name, a]));
