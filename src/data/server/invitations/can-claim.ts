/**
 * Invitations are addressed to an email, so only an account that proved it
 * owns that email may claim one. Development sign-ups are never verified.
 */
export function canClaimInvitations<T extends { emailVerified: boolean }>(
  user: T | undefined
): user is T {
  return user !== undefined && (user.emailVerified || __DEV__)
}
