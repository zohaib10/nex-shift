/**
 * What's left of a deleted user's row: enough for past shifts, requests and
 * invites to read "Deleted User", nothing that identifies the person.
 */
export const ANONYMIZED_USER = {
  firstName: 'Deleted',
  lastName: 'User',
  phoneNumber: '',
  emailVerified: false,
  phoneVerified: false,
  hiddenDashboardCards: [] as string[],
  mutedPushCategories: [] as string[],
  niaOnboarding: null,
  availabilitySetAt: null,
};

/**
 * Keeps users.email unique without the real address, and frees that address
 * for a new sign-up. `.invalid` is reserved (RFC 2606), so nothing is ever
 * delivered there.
 */
export const anonymizedEmail = (userId: string) =>
  `deleted-${userId}@deleted.invalid`;

/** Replaces supabaseId once the Supabase user is gone (the column is unique). */
export const deletedSupabaseId = (userId: string) => `deleted:${userId}`;
