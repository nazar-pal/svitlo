import * as authzPolicy from '@/data/shared/authz/policy'
import type { OrgEmailInput } from '@/data/shared/facts/contracts'
import { defineDecision, factPlanFor } from '@/data/shared/facts/decisions'

import {
  acceptInvitationPolicy,
  cancelInvitationPolicy,
  createInvitationPolicy,
  declineInvitationPolicy,
  type AcceptInvitationResult,
  type InvitationRef,
  type PolicyResult
} from './index'

// ── createInvitation ────────────────────────────────────────────────────────

interface CreateInvitationArgs {
  callerUserId: string
  organizationId: string
  inviteeEmail: string
}

interface CreateInvitationFacts {
  authzOrg: authzPolicy.OrgAuthzFact | null
  existing?: InvitationRef | null
  alreadyMember?: boolean
}

const createInvitationPlan = factPlanFor<
  CreateInvitationArgs,
  CreateInvitationFacts
>()

function orgEmailInput(args: CreateInvitationArgs): OrgEmailInput | null {
  const inviteeEmail = args.inviteeEmail.trim().toLowerCase()
  if (inviteeEmail === '') return null
  return { organizationId: args.organizationId, inviteeEmail }
}

export const createInvitation = defineDecision<
  CreateInvitationArgs,
  CreateInvitationFacts,
  PolicyResult
>({
  plan: [
    createInvitationPlan('authzOrg', 'authz.org', a => a.organizationId),
    // Members-screen affordance gate passes `inviteeEmail: ''` before the
    // user has typed one; skip the lookups in that case so we don't spend a
    // query on an email that will never match. The rule reads
    // `alreadyInvited` as truthy on the `existing` fact so the skip
    // (undefined) and a real miss (null) both land on `false`.
    createInvitationPlan('existing', 'invitation.byOrgAndEmail', orgEmailInput),
    createInvitationPlan(
      'alreadyMember',
      'orgMembership.hasForEmailAndOrg',
      orgEmailInput
    )
  ],
  rule: (args, facts) =>
    createInvitationPolicy({
      isOrgAdmin: authzPolicy.isOrgAdmin(
        args.callerUserId,
        facts.authzOrg?.adminUserId ?? null
      ),
      alreadyInvited: !!facts.existing,
      alreadyMember: facts.alreadyMember ?? false
    })
})

// ── acceptInvitation ────────────────────────────────────────────────────────

interface AcceptInvitationArgs {
  userId: string
  userEmail: string
  invitationId: string
}

interface AcceptInvitationFacts {
  invitation: InvitationRef | null
  alreadyMember?: boolean
}

const acceptInvitationPlan = factPlanFor<
  AcceptInvitationArgs,
  AcceptInvitationFacts
>()

export const acceptInvitation = defineDecision<
  AcceptInvitationArgs,
  AcceptInvitationFacts,
  AcceptInvitationResult
>({
  plan: [
    acceptInvitationPlan('invitation', 'invitation.byId', a => a.invitationId),
    acceptInvitationPlan(
      'alreadyMember',
      'orgMembership.hasForUserAndOrg',
      // Skip the membership lookup when the invitation is gone — the policy
      // short-circuits on `!invitation` anyway and there is no orgId to
      // query against.
      (a, f) =>
        f.invitation
          ? { userId: a.userId, organizationId: f.invitation.organizationId }
          : null
    )
  ],
  rule: (args, facts) =>
    acceptInvitationPolicy({
      invitation: facts.invitation,
      userEmail: args.userEmail,
      alreadyMember: facts.alreadyMember ?? false
    })
})

// ── declineInvitation ───────────────────────────────────────────────────────

interface DeclineInvitationArgs {
  userEmail: string
  invitationId: string
}

interface DeclineInvitationFacts {
  invitation: InvitationRef | null
}

const declineInvitationPlan = factPlanFor<
  DeclineInvitationArgs,
  DeclineInvitationFacts
>()

export const declineInvitation = defineDecision<
  DeclineInvitationArgs,
  DeclineInvitationFacts,
  PolicyResult
>({
  plan: [
    declineInvitationPlan('invitation', 'invitation.byId', a => a.invitationId)
  ],
  rule: (args, facts) =>
    declineInvitationPolicy({
      invitation: facts.invitation,
      userEmail: args.userEmail
    })
})

// ── cancelInvitation ────────────────────────────────────────────────────────

interface CancelInvitationArgs {
  callerUserId: string
  invitationId: string
}

interface CancelInvitationFacts {
  invitation: InvitationRef | null
  authzOrg?: authzPolicy.OrgAuthzFact | null
}

const cancelInvitationPlan = factPlanFor<
  CancelInvitationArgs,
  CancelInvitationFacts
>()

export const cancelInvitation = defineDecision<
  CancelInvitationArgs,
  CancelInvitationFacts,
  PolicyResult
>({
  plan: [
    cancelInvitationPlan('invitation', 'invitation.byId', a => a.invitationId),
    cancelInvitationPlan(
      'authzOrg',
      'authz.org',
      (_a, f) => f.invitation?.organizationId ?? null
    )
  ],
  rule: (args, facts) =>
    cancelInvitationPolicy({
      invitation: facts.invitation,
      isCallerOrgAdmin: authzPolicy.isOrgAdmin(
        args.callerUserId,
        facts.authzOrg?.adminUserId ?? null
      )
    })
})
