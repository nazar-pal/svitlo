import {
  policyFail as fail,
  type PolicyResult
} from '@/data/shared/policy-result'

// Fact shapes the member-lifecycle policy needs. `id` is the membership
// row id — both entry points (admin-removes and self-leaves) need it for
// the downstream transfer-and-delete side effect, so carrying it on
// MemberRef lets the policy result be a single shape.
export interface MemberRef {
  id: string
  organizationId: string
  userId: string
}

// Both lifecycle policies surface the resolved `member` + `adminUserId` on
// success so callers can transfer the assignments and delete the membership
// without null-guarding the facts a second time. Follows the precedent set
// by `acceptInvitationPolicy` / `deleteOrganizationPolicy`.
export type MemberLifecycleResult =
  | { ok: true; member: MemberRef; adminUserId: string }
  | Exclude<PolicyResult, { ok: true }>

export const removeMemberPolicy = (facts: {
  member: MemberRef | null
  isCallerOrgAdmin: boolean
  adminUserId: string | null
}): MemberLifecycleResult => {
  if (!facts.member) return fail('MEMBER_NOT_FOUND')
  if (!facts.isCallerOrgAdmin) return fail('ONLY_ADMIN_CAN_REMOVE_MEMBERS')
  if (!facts.adminUserId) return fail('ORGANIZATION_NOT_FOUND')
  return { ok: true, member: facts.member, adminUserId: facts.adminUserId }
}

export const leaveOrganizationPolicy = (facts: {
  member: MemberRef | null
  isCallerOrgAdmin: boolean
  adminUserId: string | null
}): MemberLifecycleResult => {
  // Admin check runs first so an admin trying to leave their own org gets
  // the clearer ADMIN_CANNOT_LEAVE instead of the generic NOT_MEMBER_OF_ORG.
  if (facts.isCallerOrgAdmin) return fail('ADMIN_CANNOT_LEAVE')
  if (!facts.member) return fail('NOT_MEMBER_OF_ORG')
  if (!facts.adminUserId) return fail('ORGANIZATION_NOT_FOUND')
  return { ok: true, member: facts.member, adminUserId: facts.adminUserId }
}
