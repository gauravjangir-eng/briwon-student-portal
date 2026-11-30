/** Portal account status shown on the User management page. */
export type AccountStatus = "not_invited" | "invited" | "active" | "inactive";

export type AuthInfo = { invited_at: string | null; email_confirmed_at: string | null; last_sign_in_at: string | null };

/**
 * - not_invited: a student / mentor record with no portal account yet
 * - invited: an account exists but the person has not opened the invitation yet
 * - active: the person accepted the invitation (or has signed in) and access is on
 * - inactive: an admin switched portal access off
 */
export function accountStatus(profile: { is_active: boolean } | null | undefined, auth: AuthInfo | null | undefined): AccountStatus {
  if (!profile) return "not_invited";
  if (!profile.is_active) return "inactive";
  if (!auth || (!auth.email_confirmed_at && !auth.last_sign_in_at)) return "invited";
  return "active";
}

/** Invitation column: never sent, sent (waiting), or accepted. */
export function invitationStatus(recordInvitedAt: string | null | undefined, auth: AuthInfo | null | undefined): { label: "Not sent" | "Sent" | "Accepted"; at: string | null } {
  if (auth?.email_confirmed_at || auth?.last_sign_in_at) return { label: "Accepted", at: auth.email_confirmed_at ?? auth.last_sign_in_at };
  const sent = auth?.invited_at ?? recordInvitedAt ?? null;
  return sent ? { label: "Sent", at: sent } : { label: "Not sent", at: null };
}
