import { z } from 'zod'

import { zNonEmptyString } from './helpers'

export const insertOrganizationSchema = z.object({
  name: zNonEmptyString
})

export type InsertOrganizationInput = z.input<typeof insertOrganizationSchema>

export const insertInvitationSchema = z.object({
  organizationId: z.string(),
  inviteeEmail: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: 'MUST_BE_VALID_EMAIL' }))
})

export type InsertInvitationInput = z.input<typeof insertInvitationSchema>

export const updateOrganizationSchema = z.object({
  name: zNonEmptyString
})

export type UpdateOrganizationInput = z.input<typeof updateOrganizationSchema>
