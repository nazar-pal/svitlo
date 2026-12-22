import type { EditableItem } from '@/components/suggestion-card'
import type { SuggestionTask } from '@/data/shared/maintenance-suggestion'
import {
  insertMaintenanceTemplateSchema,
  type InsertMaintenanceTemplateInput
} from '@/data/shared/validation'
import { validateWithZod } from '@/lib/hooks/forms'
import { usesCalendar, usesHours } from '@/lib/maintenance/trigger-type'
import { parseDecimal } from '@/lib/utils/parse-decimal'

export type MaintenanceInput = Omit<
  InsertMaintenanceTemplateInput,
  'generatorId'
>

export const EMPTY_ITEM: EditableItem = {
  taskName: '',
  description: '',
  triggerType: 'hours',
  hoursText: '',
  daysText: '',
  isOneTime: false,
  selected: true
}

export function toEditableItem(task: SuggestionTask): EditableItem {
  return {
    taskName: task.taskName,
    description: task.description,
    triggerType: task.triggerType,
    hoursText: task.triggerHoursInterval?.toString() ?? '',
    daysText: task.triggerCalendarDays?.toString() ?? '',
    isOneTime: task.isOneTime,
    selected: true
  }
}

/** Untouched cards are skipped; there is nothing in them to lose. */
export function willBeSaved(item: EditableItem): boolean {
  const text = item.taskName + item.description + item.hoursText + item.daysText
  return item.selected && text.trim() !== ''
}

/**
 * Leaves out the field the trigger type hides, whatever it still contains. A
 * blank stays missing, so that it is reported as required.
 */
export function toMaintenanceInput(item: EditableItem): MaintenanceInput {
  return {
    taskName: item.taskName,
    description: item.description || undefined,
    triggerType: item.triggerType,
    triggerHoursInterval:
      usesHours(item.triggerType) && item.hoursText.trim()
        ? parseDecimal(item.hoursText)
        : undefined,
    triggerCalendarDays:
      usesCalendar(item.triggerType) && item.daysText.trim()
        ? parseDecimal(item.daysText)
        : undefined,
    isOneTime: item.isOneTime
  }
}

export function itemErrors(item: EditableItem): Record<string, string> {
  if (!willBeSaved(item)) return {}
  const result = validateWithZod(insertMaintenanceTemplateSchema, {
    ...toMaintenanceInput(item),
    // Assigned when the generator is saved.
    generatorId: 'placeholder'
  })
  return result.ok ? {} : (result.fieldErrors ?? {})
}
