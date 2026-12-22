import * as authzPolicy from '@/data/shared/authz/policy'
import { defineDecision, factPlanFor } from '@/data/shared/facts/decisions'
import type { TriggerType } from '@/lib/maintenance/trigger-type'

import {
  createMaintenanceTemplatePolicy,
  deleteMaintenanceRecordPolicy,
  deleteMaintenanceTemplatePolicy,
  recordMaintenancePolicy,
  updateMaintenanceRecordPolicy,
  updateMaintenanceTemplatePolicy,
  type PolicyResult,
  type RecordRef,
  type TemplateRef,
  type UpdateTemplateInput
} from './index'

// ── createTemplate ──────────────────────────────────────────────────────────

interface CreateTemplateArgs {
  userId: string
  generatorId: string
}

interface CreateTemplateFacts {
  authzGenerator: authzPolicy.GeneratorAuthzFact | null
}

const createTemplatePlan = factPlanFor<
  CreateTemplateArgs,
  CreateTemplateFacts
>()

export const createTemplate = defineDecision<
  CreateTemplateArgs,
  CreateTemplateFacts,
  PolicyResult
>({
  plan: [
    createTemplatePlan('authzGenerator', 'authz.generator', a => ({
      userId: a.userId,
      generatorId: a.generatorId
    }))
  ],
  rule: (args, facts) =>
    createMaintenanceTemplatePolicy({
      generatorExists: facts.authzGenerator !== null,
      isCallerGeneratorOrgAdmin: authzPolicy.isOrgAdmin(
        args.userId,
        facts.authzGenerator?.orgAdminUserId ?? null
      )
    })
})

// ── updateTemplate ──────────────────────────────────────────────────────────

interface UpdateTemplateArgs {
  userId: string
  templateId: string
  update: UpdateTemplateInput
}

interface UpdateTemplateFacts {
  template: TemplateRef | null
  authzGenerator?: authzPolicy.GeneratorAuthzFact | null
}

const updateTemplatePlan = factPlanFor<
  UpdateTemplateArgs,
  UpdateTemplateFacts
>()

export const updateTemplate = defineDecision<
  UpdateTemplateArgs,
  UpdateTemplateFacts,
  PolicyResult
>({
  plan: [
    updateTemplatePlan(
      'template',
      'maintenanceTemplate.byId',
      a => a.templateId
    ),
    updateTemplatePlan('authzGenerator', 'authz.generator', (a, f) =>
      f.template
        ? { userId: a.userId, generatorId: f.template.generatorId }
        : null
    )
  ],
  rule: (args, facts) => {
    const template = facts.template
    if (!template)
      return updateMaintenanceTemplatePolicy({
        templateExists: false,
        isCallerGeneratorOrgAdmin: false,
        mergedTriggerType: null,
        mergedHours: null,
        mergedCalendarDays: null
      })
    // Trigger-field merging lives here, not in the pure policy. If the
    // update doesn't touch `triggerType`, the policy short-circuits the
    // companion-field branches via `mergedTriggerType = null`.
    const mergedTriggerType: TriggerType | null =
      args.update.triggerType ?? null
    const mergedHours =
      args.update.triggerHoursInterval !== undefined
        ? args.update.triggerHoursInterval
        : template.triggerHoursInterval
    const mergedCalendarDays =
      args.update.triggerCalendarDays !== undefined
        ? args.update.triggerCalendarDays
        : template.triggerCalendarDays
    return updateMaintenanceTemplatePolicy({
      templateExists: true,
      isCallerGeneratorOrgAdmin: authzPolicy.isOrgAdmin(
        args.userId,
        facts.authzGenerator?.orgAdminUserId ?? null
      ),
      mergedTriggerType,
      mergedHours,
      mergedCalendarDays
    })
  }
})

// ── deleteTemplate ──────────────────────────────────────────────────────────

interface DeleteTemplateArgs {
  userId: string
  templateId: string
}

interface DeleteTemplateFacts {
  template: TemplateRef | null
  authzGenerator?: authzPolicy.GeneratorAuthzFact | null
}

const deleteTemplatePlan = factPlanFor<
  DeleteTemplateArgs,
  DeleteTemplateFacts
>()

export const deleteTemplate = defineDecision<
  DeleteTemplateArgs,
  DeleteTemplateFacts,
  PolicyResult
>({
  plan: [
    deleteTemplatePlan(
      'template',
      'maintenanceTemplate.byId',
      a => a.templateId
    ),
    deleteTemplatePlan('authzGenerator', 'authz.generator', (a, f) =>
      f.template
        ? { userId: a.userId, generatorId: f.template.generatorId }
        : null
    )
  ],
  rule: (args, facts) =>
    deleteMaintenanceTemplatePolicy({
      templateExists: facts.template !== null,
      isCallerGeneratorOrgAdmin: authzPolicy.isOrgAdmin(
        args.userId,
        facts.authzGenerator?.orgAdminUserId ?? null
      )
    })
})

// ── recordMaintenance ───────────────────────────────────────────────────────

interface RecordMaintenanceArgs {
  userId: string
  generatorId: string
  templateId: string
}

interface RecordMaintenanceFacts {
  authzGenerator: authzPolicy.GeneratorAuthzFact | null
  template: TemplateRef | null
}

const recordMaintenancePlan = factPlanFor<
  RecordMaintenanceArgs,
  RecordMaintenanceFacts
>()

export const recordMaintenance = defineDecision<
  RecordMaintenanceArgs,
  RecordMaintenanceFacts,
  PolicyResult
>({
  plan: [
    recordMaintenancePlan('authzGenerator', 'authz.generator', a => ({
      userId: a.userId,
      generatorId: a.generatorId
    })),
    recordMaintenancePlan(
      'template',
      'maintenanceTemplate.byId',
      a => a.templateId
    )
  ],
  rule: (args, facts) =>
    recordMaintenancePolicy({
      generatorExists: facts.authzGenerator !== null,
      hasGeneratorAccess: authzPolicy.canAccessGeneratorFact(
        args.userId,
        facts.authzGenerator
      ),
      templateExists: facts.template !== null,
      templateGeneratorId: facts.template?.generatorId ?? null,
      requestedGeneratorId: args.generatorId
    })
})

// ── deleteRecord ────────────────────────────────────────────────────────────

interface DeleteRecordArgs {
  userId: string
  recordId: string
}

interface DeleteRecordFacts {
  record: RecordRef | null
  authzGenerator?: authzPolicy.GeneratorAuthzFact | null
}

const deleteRecordPlan = factPlanFor<DeleteRecordArgs, DeleteRecordFacts>()

export const deleteRecord = defineDecision<
  DeleteRecordArgs,
  DeleteRecordFacts,
  PolicyResult
>({
  plan: [
    deleteRecordPlan('record', 'maintenanceRecord.byId', a => a.recordId),
    deleteRecordPlan('authzGenerator', 'authz.generator', (a, f) =>
      f.record ? { userId: a.userId, generatorId: f.record.generatorId } : null
    )
  ],
  rule: (args, facts) =>
    deleteMaintenanceRecordPolicy({
      recordExists: facts.record !== null,
      hasGeneratorAccess: authzPolicy.canAccessGeneratorFact(
        args.userId,
        facts.authzGenerator
      ),
      isOwnerOrAdmin: authzPolicy.isOwnerOrGeneratorAdmin(
        args.userId,
        facts.record?.performedByUserId ?? null,
        facts.authzGenerator
      )
    })
})

// ── updateRecord ────────────────────────────────────────────────────────────

interface UpdateRecordArgs {
  userId: string
  recordId: string
  performedAt: string
  now: Date
}

interface UpdateRecordFacts {
  record: RecordRef | null
  authzGenerator?: authzPolicy.GeneratorAuthzFact | null
}

const updateRecordPlan = factPlanFor<UpdateRecordArgs, UpdateRecordFacts>()

export const updateRecord = defineDecision<
  UpdateRecordArgs,
  UpdateRecordFacts,
  PolicyResult
>({
  plan: [
    updateRecordPlan('record', 'maintenanceRecord.byId', a => a.recordId),
    updateRecordPlan('authzGenerator', 'authz.generator', (a, f) =>
      f.record ? { userId: a.userId, generatorId: f.record.generatorId } : null
    )
  ],
  rule: (args, facts) =>
    updateMaintenanceRecordPolicy({
      recordExists: facts.record !== null,
      hasGeneratorAccess: authzPolicy.canAccessGeneratorFact(
        args.userId,
        facts.authzGenerator
      ),
      isOwnerOrAdmin: authzPolicy.isOwnerOrGeneratorAdmin(
        args.userId,
        facts.record?.performedByUserId ?? null,
        facts.authzGenerator
      ),
      performedAt: args.performedAt,
      now: args.now
    })
})
