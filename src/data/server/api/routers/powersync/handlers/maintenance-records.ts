import { eq } from 'drizzle-orm'

import { maintenanceRecords } from '@/data/server/db-schema'

import { replayShieldNotFound } from './replay'
import { transformSyncRow } from '../transform'
import {
  earlierOf,
  fail,
  isParseableDateString,
  ok,
  withClockSkew,
  type Insert,
  type TableHandler
} from './types'

export const handleMaintenanceRecords: TableHandler = async ctx => {
  const { db, userId, op, id, data } = ctx
  const checks = ctx.checks.maintenance

  if (op === 'insert') {
    const values = transformSyncRow(maintenanceRecords, data)
    const generatorId = values.generatorId as string
    const templateId = values.templateId as string

    const result = await checks.recordMaintenance({
      userId,
      generatorId,
      templateId
    })
    if (!result.ok) return fail(result.code)

    await db
      .insert(maintenanceRecords)
      .values({
        ...values,
        id,
        performedByUserId: userId,
        // A record dated in the future would hide overdue maintenance.
        ...(values.performedAt && {
          performedAt: earlierOf(values.performedAt, ctx.now())
        })
      } as Insert<typeof maintenanceRecords>)
      .onConflictDoNothing()
    return ok
  }

  if (op === 'delete') {
    const shielded = replayShieldNotFound(
      await checks.deleteRecord({ userId, recordId: id }),
      'RECORD_NOT_FOUND'
    )
    if (shielded.status === 'consume') return shielded.result

    await db.delete(maintenanceRecords).where(eq(maintenanceRecords.id, id))
    return ok
  }

  if (op === 'update') {
    // Two wire shapes reach this branch:
    //   notes-only edit  → { notes }
    //   performedAt edit → { performed_at, notes? } from EditMaintenanceScreen
    // `performed_at` presence picks the richer rule (`updateRecord` enforces
    // the future-date check); plain notes edits keep using `deleteRecord`,
    // whose policy is the exact "row exists + caller may change it" gate we
    // need without dragging an irrelevant `performedAt` arg through.
    const fields: Partial<Insert<typeof maintenanceRecords>> = {}
    if ('notes' in data)
      fields.notes = data.notes == null ? null : String(data.notes)

    let result: Awaited<ReturnType<typeof checks.deleteRecord>>
    if ('performed_at' in data) {
      const performedAt = data.performed_at
      if (!isParseableDateString(performedAt))
        return fail('Invalid performed_at')
      result = await checks.updateRecord({
        userId,
        recordId: id,
        performedAt,
        now: withClockSkew(ctx.now())
      })
      fields.performedAt = new Date(performedAt)
    } else {
      result = await checks.deleteRecord({ userId, recordId: id })
    }
    if (!result.ok) return fail(result.code)

    if (Object.keys(fields).length > 0)
      await db
        .update(maintenanceRecords)
        .set(fields)
        .where(eq(maintenanceRecords.id, id))

    return ok
  }

  return fail('Invalid operation on maintenance_records')
}
