import {
  ControlField,
  Description,
  FieldError,
  Input,
  Label,
  Tabs,
  TextField
} from 'heroui-native'
import { Text, View } from 'react-native'

import { useTranslation } from '@/lib/i18n'
import { selection } from '@/lib/haptics'
import {
  TRIGGER_TYPES,
  type TriggerType,
  isTriggerType,
  usesCalendar,
  usesHours
} from '@/lib/maintenance/trigger-type'

export interface EditableItem {
  taskName: string
  description: string
  triggerType: TriggerType
  // Kept as typed: a number would lose the separator in "12," before the next
  // digit arrives and turn 12.5 into 125.
  hoursText: string
  daysText: string
  isOneTime: boolean
  selected: boolean
}

export function SuggestionCard({
  item,
  errors = {},
  onToggle,
  onUpdate
}: {
  item: EditableItem
  /** Keyed by the field names of `insertMaintenanceTemplateSchema`. */
  errors?: Partial<Record<string, string>>
  onToggle: () => void
  onUpdate: (update: Partial<EditableItem>) => void
}) {
  const { t } = useTranslation()
  const triggerShortLabels: Record<TriggerType, string> = {
    hours: t('maintenanceTemplate.hours'),
    calendar: t('maintenanceTemplate.calendar'),
    whichever_first: t('maintenanceTemplate.first')
  }
  const showHours = usesHours(item.triggerType)
  const showCalendar = usesCalendar(item.triggerType)

  return (
    <View className={`py-3 ${!item.selected ? 'opacity-40' : ''}`}>
      <ControlField
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.selected }}
        isSelected={item.selected}
        onSelectedChange={() => {
          selection()
          onToggle()
        }}
        className="flex-row items-center gap-3"
      >
        <ControlField.Indicator variant="checkbox" />
        <Text
          className="text-foreground flex-1 text-[15px] font-medium"
          numberOfLines={item.selected ? undefined : 1}
        >
          {item.taskName}
        </Text>
      </ControlField>

      {item.selected ? (
        <View className="mt-3 ml-9 gap-3">
          <TextField isInvalid={!!errors.taskName}>
            <Label>{t('maintenanceTemplate.taskName')}</Label>
            <Input
              value={item.taskName}
              onChangeText={v => onUpdate({ taskName: v })}
            />
            <FieldError>{errors.taskName}</FieldError>
          </TextField>

          <TextField>
            <Label>{t('generator.description')}</Label>
            <Input
              value={item.description}
              onChangeText={v => onUpdate({ description: v })}
              multiline
            />
          </TextField>

          <View className="gap-2">
            <Text className="text-foreground text-sm font-medium">
              {t('maintenanceTemplate.triggerType')}
            </Text>
            <Tabs
              value={item.triggerType}
              onValueChange={v => {
                selection()
                if (isTriggerType(v)) onUpdate({ triggerType: v })
              }}
            >
              <Tabs.List>
                <Tabs.Indicator />
                {TRIGGER_TYPES.map(type => (
                  <Tabs.Trigger key={type} value={type}>
                    <Tabs.Label>{triggerShortLabels[type]}</Tabs.Label>
                  </Tabs.Trigger>
                ))}
              </Tabs.List>
            </Tabs>
          </View>

          {showHours ? (
            <TextField isInvalid={!!errors.triggerHoursInterval}>
              <Label>{t('maintenanceTemplate.hoursInterval')}</Label>
              <Input
                value={item.hoursText}
                onChangeText={v => onUpdate({ hoursText: v })}
                keyboardType="decimal-pad"
              />
              <Description>
                {t('maintenanceTemplate.runHoursBetween')}
              </Description>
              <FieldError>{errors.triggerHoursInterval}</FieldError>
            </TextField>
          ) : null}

          {showCalendar ? (
            <TextField isInvalid={!!errors.triggerCalendarDays}>
              <Label>{t('maintenanceTemplate.calendarDays')}</Label>
              <Input
                value={item.daysText}
                onChangeText={v => onUpdate({ daysText: v })}
                keyboardType="number-pad"
              />
              <Description>{t('maintenanceTemplate.daysBetween')}</Description>
              <FieldError>{errors.triggerCalendarDays}</FieldError>
            </TextField>
          ) : null}

          <ControlField
            accessibilityRole="checkbox"
            accessibilityState={{ checked: item.isOneTime }}
            isSelected={item.isOneTime}
            onSelectedChange={() => {
              selection()
              onUpdate({ isOneTime: !item.isOneTime })
            }}
            className="flex-row items-center gap-3"
          >
            <ControlField.Indicator variant="checkbox" />
            <Text className="text-foreground text-sm">
              {t('maintenanceTemplate.oneTimeTask')}
            </Text>
          </ControlField>
        </View>
      ) : null}
    </View>
  )
}
