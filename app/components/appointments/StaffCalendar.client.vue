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

function labelToolbarButtons() {
  const map: Record<string, string> = {
    'wxi-angle-left': 'Periodo anterior',
    'wxi-angle-right': 'Periodo siguiente',
    'wxi-plus': 'Nueva cita',
    'wxi-calendar': 'Selector de fecha',
  }
  for (const [cls, label] of Object.entries(map)) {
    document.querySelectorAll(`.yunis-calendar button:has(.${cls})`).forEach((btn) => {
      if (!btn.getAttribute('aria-label')) btn.setAttribute('aria-label', label)
    })
  }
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
  nextTick(() => {
    emitRange()
    labelToolbarButtons()
  })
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
.yunis-calendar :deep(*:not(i)) {
  font-family: var(--font-sans);
}

/* Crisp inline SVG icons for SVAR toolbar when :fonts="false" disables its CDN icon font */
.yunis-calendar :deep(.wx-button.wx-icon) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2rem;
  min-height: 2rem;
  padding: 0.25rem;
}

.yunis-calendar :deep(i[class*="wxi-"]) {
  display: inline-block;
  width: 1rem;
  height: 1rem;
  flex-shrink: 0;
  font-style: normal;
  background-color: currentColor;
  mask-repeat: no-repeat;
  mask-position: center;
  mask-size: contain;
  -webkit-mask-repeat: no-repeat;
  -webkit-mask-position: center;
  -webkit-mask-size: contain;
}

.yunis-calendar :deep(.wxi-angle-left) {
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.25' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m15 18-6-6 6-6'/%3E%3C/svg%3E");
  -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.25' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m15 18-6-6 6-6'/%3E%3C/svg%3E");
}

.yunis-calendar :deep(.wxi-angle-right) {
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.25' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m9 18 6-6-6-6'/%3E%3C/svg%3E");
  -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.25' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m9 18 6-6-6-6'/%3E%3C/svg%3E");
}

.yunis-calendar :deep(.wxi-plus) {
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.25' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12h14'/%3E%3Cpath d='M12 5v14'/%3E%3C/svg%3E");
  -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.25' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12h14'/%3E%3Cpath d='M12 5v14'/%3E%3C/svg%3E");
}

.yunis-calendar :deep(.wxi-close) {
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.25' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M18 6 6 18'/%3E%3Cpath d='m6 6 12 12'/%3E%3C/svg%3E");
  -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.25' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M18 6 6 18'/%3E%3Cpath d='m6 6 12 12'/%3E%3C/svg%3E");
}

.yunis-calendar :deep(.wxi-angle-down),
.yunis-calendar :deep(.wxi-menu-down) {
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.25' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.25' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
}

.yunis-calendar :deep(.wxi-calendar) {
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M8 2v4'/%3E%3Cpath d='M16 2v4'/%3E%3Crect width='18' height='18' x='3' y='4' rx='2'/%3E%3Cpath d='M3 10h18'/%3E%3C/svg%3E");
  -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M8 2v4'/%3E%3Cpath d='M16 2v4'/%3E%3Crect width='18' height='18' x='3' y='4' rx='2'/%3E%3Cpath d='M3 10h18'/%3E%3C/svg%3E");
}

/* Match Yunis primary contrast on SVAR primary action button & fix light-theme time-axis contrast */
.yunis-calendar :deep(.wx-button.wx-primary) {
  background-color: var(--color-primary);
  color: var(--color-primary-content);
}

.yunis-calendar :deep(.wx-button.wx-primary:hover) {
  background-color: color-mix(in srgb, var(--color-primary) 88%, black);
  color: var(--color-primary-content);
}

.yunis-calendar :deep(.wx-y-header-cell) {
  color: var(--yunis-muted-content);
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
