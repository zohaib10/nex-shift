/**
 * A staff member asking to change one of their published, not-yet-started shifts.
 *
 * time_off    — they can't work it. Approving makes it an open shift.
 * time_change — different times (proposedStartsAt/EndsAt). Approving moves the shift.
 * swap        — trade it for a coworker's shift (targetShift). The coworker
 *               agrees first, then a manager approves; approving swaps the assignees.
 *
 * Status:
 *   awaiting_coworker → pending (coworker agreed) | declined (coworker said no)
 *   pending           → approved | denied (by a manager of the shift's location)
 *   awaiting_coworker / pending → cancelled (requester withdrew, or a manager
 *                     changed, cancelled or reassigned one of the shifts)
 *
 * A shift has at most one open request, counting swaps that target it.
 */
export const SHIFT_REQUEST_TYPES = ['time_off', 'time_change', 'swap'] as const;
export type ShiftRequestType = (typeof SHIFT_REQUEST_TYPES)[number];

export const SHIFT_REQUEST_STATUSES = [
  'awaiting_coworker',
  'pending',
  'approved',
  'denied',
  'declined',
  'cancelled',
] as const;
export type ShiftRequestStatus = (typeof SHIFT_REQUEST_STATUSES)[number];

/** Still waiting on someone. */
export const OPEN_REQUEST_STATUSES: ShiftRequestStatus[] = [
  'awaiting_coworker',
  'pending',
];

/** How far ahead to look for coworkers' shifts to swap with. */
export const SWAP_LOOKAHEAD_DAYS = 28;
