import type {
  GeneratorAuthzFact,
  OrgAuthzFact
} from '@/data/shared/authz/policy'
import type { InvitationRef } from '@/data/shared/invitations'
import type { RecordRef, TemplateRef } from '@/data/shared/maintenance'
import type { MemberRef } from '@/data/shared/members'
import type { OrganizationRef } from '@/data/shared/organizations'
import type { SessionRef } from '@/data/shared/sessions'

// One contract per fact key: the input a decision plan supplies and the fact
// shape a resolver must produce. Both side-specific registries are
// `satisfies`-checked against this map, so a typo'd key in a plan, a
// resolver missing on either side, or an input/fact shape drifting between
// the SQLite and Postgres implementations is a compile error instead of a
// runtime throw.

export interface GeneratorUserInput {
  userId: string
  generatorId: string
}

// Bare existence ref for `generator.byId`. Generators have no shared domain
// module (their decisions carry all the shape they need), so the ref lives
// here with the other cross-side contract shapes.
export interface GeneratorRef {
  id: string
}

export interface OrgMemberInput {
  userId: string
  organizationId: string
}

export interface OrgEmailInput {
  organizationId: string
  inviteeEmail: string
}

// Re-exported so the registries can import every fact shape from one
// place while the shapes stay owned by their domain modules — a field
// added to `MemberRef` now reaches both registries and the `satisfies`
// check catches the drift.
export type { InvitationRef, MemberRef, OrganizationRef, TemplateRef }

interface FactContracts {
  'session.byId': { input: string; fact: SessionRef | null }
  'session.hasOpenForGenerator': { input: string; fact: boolean }
  'generator.byId': { input: string; fact: GeneratorRef | null }
  'generator.orgId': { input: string; fact: string | null }
  'authz.generator': {
    input: GeneratorUserInput
    fact: GeneratorAuthzFact | null
  }
  'authz.org': { input: string; fact: OrgAuthzFact | null }
  'organization.byId': { input: string; fact: OrganizationRef | null }
  'orgMembership.hasForUserAndOrg': { input: OrgMemberInput; fact: boolean }
  // True for the org admin too, who has no organization_members row.
  'orgMembership.hasForEmailAndOrg': { input: OrgEmailInput; fact: boolean }
  'orgMembership.byUserAndOrg': {
    input: OrgMemberInput
    fact: MemberRef | null
  }
  'orgMembership.byId': { input: string; fact: MemberRef | null }
  'assignment.hasForUserAndGenerator': {
    input: GeneratorUserInput
    fact: boolean
  }
  'invitation.byId': { input: string; fact: InvitationRef | null }
  // `inviteeEmail` arrives pre-normalized (trim + lowercase) by the
  // `createInvitation` plan; both registries re-normalize as defence-in-depth.
  'invitation.byOrgAndEmail': {
    input: OrgEmailInput
    fact: InvitationRef | null
  }
  'maintenanceTemplate.byId': { input: string; fact: TemplateRef | null }
  'maintenanceRecord.byId': { input: string; fact: RecordRef | null }
}

export type FactKey = keyof FactContracts
export type FactInput<K extends FactKey> = FactContracts[K]['input']
export type FactOf<K extends FactKey> = FactContracts[K]['fact']
