<script setup lang="ts">
import type { AppointmentDto } from '#shared/types'
import { Calendar, type CalendarInstanceApi, type EventContext, Willow, WillowDark } from '@svar-ui/vue-calendar'
import { es } from '@svar-ui/calendar-locales'
import { es as esCore } from '@svar-ui/core-locales'
import { Locale } from '@svar-ui/vue-core'
import '@svar-ui/vue-calendar/all.css'

/**
 * Visual layer only (SVAR Vue Calendar 2.7.1, MIT, client-side). The free edition has no timezone
 * support, so events are passed as salon wall-clock Dates and converted back to UTC on change.
 * Every gesture is persisted through the server, which revalidates hours, closures and overlap;
 * a rejected gesture is cancelled and the event stays where it was.
 */
const props = defineProps<{
  appointments: AppointmentDto[]
  timezone: string
  date: Date
  startHour: number
  endHour: number
  slotMinutes: number
}>()

const emit = defineEmits<{
  select: [id: string]
  create: [range: { startsAt: string, endsAt: string }]
  move: [payload: { id: string, startsAt: string, endsAt: string, done: (ok: boolean) => void }]
  range: [range: { from: string, to: string }]
}>()

const { isDark } = useTheme()
const words = { ...esCore, ...es }

const events = computed(() => props.appointments
  .filter(a => a.status !== 'cancelled')
  .map(a => ({
    id: a.id,
    start: toSalonWallDate(a.startsAt, props.timezone),
    end: toSalonWallDate(a.endsAt, props.timezone),
    text: `${a.status === 'pending' ? '⏳ ' : ''}${a.clientName}`,
    status: a.status,
  })))

const views = computed(() => {
  const timeGrid = { yScale: { startHour: props.startHour, endHour: props.endHour, snapStep: Math.min(30, props.slotMinutes) } }
  return [
    { id: 'day', label: 'Día', sections: { timeGrid } },
    { id: 'week', label: 'Semana', sections: { timeGrid } },
    { id: 'month', label: 'Mes' },
  ]
})

const eventCss = (ctx: EventContext) => `yunis-ev yunis-ev-${(ctx.event as { status?: string }).status ?? 'confirmed'}`

let api: CalendarInstanceApi | undefined

function emitRange() {
  const range = api?.getState()?.visibleDateRange as { start: Date, end: Date } | undefined
  if (range) emit('range', { from: fromSalonWallDate(range.start, props.timezone), to: fromSalonWallDate(range.end, props.timezone) })
}

function init(instance: CalendarInstanceApi) {
  api = instance
  // Clicking an event opens the app's accessible dialog instead of the built-in editor.
  api.intercept('select-event', (p: { id: string | number | null }) => {
    if (p.id != null) emit('select', String(p.id))
    return false
  })
  // Creating (drag on empty grid / double click) opens the app's create dialog.
  api.intercept('add-event', (p: { event: { start?: Date, end?: Date } }) => {
    const start = p.event.start
    const end = p.event.end
    if (start && end) emit('create', { startsAt: fromSalonWallDate(start, props.timezone), endsAt: fromSalonWallDate(end, props.timezone) })
    return false
  })
  // Drag & resize are persisted first; the calendar only applies them if the server accepts.
  api.intercept('move-event', (p: { id: string | number, event: { start?: Date, end?: Date } }) => {
    const current = props.appointments.find(a => a.id === String(p.id))
    if (!current) return false
    const startsAt = p.event.start ? fromSalonWallDate(p.event.start, props.timezone) : current.startsAt
    const endsAt = p.event.end ? fromSalonWallDate(p.event.end, props.timezone) : current.endsAt
    return new Promise<boolean>(resolve => emit('move', { id: String(p.id), startsAt, endsAt, done: resolve }))
  })
  api.intercept('delete-event', () => false)
  api.on('navigate-to', () => nextTick(emitRange))
  api.on('navigate-time', () => nextTick(emitRange))
  nextTick(emitRange)
}
</script>

<template>
  <Locale :words="words">
    <component :is="isDark ? WillowDark : Willow" :fonts="false">
      <div class="yunis-calendar h-[70vh] min-h-[520px]">
        <Calendar
          :events="events"
          :date="date"
          view="week"
          :views="views"
          :event-css="eventCss"
          :init="init"
        />
      </div>
    </component>
  </Locale>
</template>

<style scoped>
.yunis-calendar :deep(.wx-calendar),
.yunis-calendar :deep(*) {
  font-family: var(--font-sans);
}
.yunis-calendar :deep(.yunis-ev-confirmed) {
  --wx-event-background: var(--color-primary);
  background: var(--color-primary);
  color: var(--color-primary-content);
}
.yunis-calendar :deep(.yunis-ev-pending) {
  background: var(--color-warning);
  color: var(--color-warning-content);
  border: 2px dashed currentColor;
}
</style>
