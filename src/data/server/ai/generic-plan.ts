import type { MaintenanceSuggestion } from '@/data/shared/maintenance-suggestion'

type Locale = 'en' | 'uk'

const taskText = {
  en: {
    oilLevel: {
      taskName: 'Oil level check',
      description: 'Check engine oil level and top up if needed'
    },
    oilChange: {
      taskName: 'Oil change',
      description: 'Drain and replace engine oil, replace oil filter'
    },
    airFilter: {
      taskName: 'Air filter',
      description: 'Inspect and clean or replace the air filter element'
    },
    sparkPlug: {
      taskName: 'Spark plug',
      description: 'Inspect, clean, or replace the spark plug'
    }
  },
  uk: {
    oilLevel: {
      taskName: 'Перевірка рівня оливи',
      description: 'Перевірте рівень моторної оливи та долийте її за потреби'
    },
    oilChange: {
      taskName: 'Заміна оливи',
      description: 'Злийте та замініть моторну оливу, замініть оливний фільтр'
    },
    airFilter: {
      taskName: 'Повітряний фільтр',
      description: 'Огляньте повітряний фільтр, очистьте або замініть його'
    },
    sparkPlug: {
      taskName: 'Свічка запалювання',
      description: 'Огляньте свічку запалювання, очистьте або замініть її'
    }
  }
} satisfies Record<Locale, unknown>

/** What the user can start from when the AI could not answer. */
export function unavailablePlan(locale: Locale): MaintenanceSuggestion {
  const text = taskText[locale]
  return {
    maxConsecutiveRunHours: 8,
    requiredRestHours: 4,
    tasks: [
      {
        ...text.oilLevel,
        triggerType: 'hours',
        triggerHoursInterval: 20,
        triggerCalendarDays: null,
        isOneTime: false
      },
      {
        ...text.oilChange,
        triggerType: 'whichever_first',
        triggerHoursInterval: 100,
        triggerCalendarDays: 180,
        isOneTime: false
      },
      {
        ...text.airFilter,
        triggerType: 'whichever_first',
        triggerHoursInterval: 200,
        triggerCalendarDays: 365,
        isOneTime: false
      },
      {
        ...text.sparkPlug,
        triggerType: 'hours',
        triggerHoursInterval: 300,
        triggerCalendarDays: null,
        isOneTime: false
      }
    ],
    sources: [],
    modelInfo: '',
    isGeneric: true,
    unavailable: true
  }
}
