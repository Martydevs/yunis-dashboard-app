<script setup lang="ts">
import { toRaw } from 'vue'
import type { BusinessHoursDto } from '#shared/types'
import {
  copyDaySchedule,
  DEFAULT_CLOSES_MIN,
  DEFAULT_OPENS_MIN,
  type HoursRow,
  type HoursSnapshotInterval,
  MINUTES_PER_DAY,
  parseTimeToMinutes,
  rowsToBusinessHours,
  validateBusinessHours,
  WEEKDAY_ORDER,
} from '~/utils/business-hours'
import { WEEKDAYS } from '~/utils/datetime'

const hours = defineModel<BusinessHoursDto[]>({ required: true })

const emit = defineEmits<{
  validityChange: [valid: boolean, firstError: string | null]
}>()

let nextUid = 0
const allocateUid = () => ++nextUid

const toLocalRows = (items: readonly BusinessHoursDto[]): HoursRow[] =>
  items.map(item => ({
    uid: allocateUid(),
    weekday: item.weekday,
    opensMin: item.opensMin >= 0 && item.opensMin < MINUTES_PER_DAY ? item.opensMin : null,
    closesMin: item.closesMin >= 0 ? item.closesMin : null,
  }))

const rows = ref<HoursRow[]>(toLocalRows(hours.value))
const snapshots = new Map<number, HoursSnapshotInterval[]>()
const openCopyWeekday = shallowRef<number | null>(null)
const copyStatusMessage = shallowRef('')
const fieldsetRef = useTemplateRef<HTMLFieldSetElement>('fieldset')

let lastSyncedModel: BusinessHoursDto[] | null = null

function commitRows(next: HoursRow[]) {
  rows.value = next
  const nextModel = rowsToBusinessHours(next)
  lastSyncedModel = nextModel
  hours.value = nextModel
}

watch(hours, (incoming) => {
  if (toRaw(incoming) === lastSyncedModel) return
  rows.value = toLocalRows(incoming)
  snapshots.clear()
  openCopyWeekday.value = null
})

const validation = computed(() => validateBusinessHours(rows.value))

watch(
  () => [validation.value.valid, validation.value.firstErrorMessage] as const,
  ([valid, firstError]) => {
    emit('validityChange', valid, firstError)
  },
  { immediate: true },
)

const byDay = computed(() =>
  WEEKDAY_ORDER.map((weekday) => {
    const dayRows = rows.value.filter(row => row.weekday === weekday)
    const hasInvalidRow = validation.value.invalidDays.has(weekday)
    return {
      weekday,
      label: WEEKDAYS[weekday],
      rows: dayRows,
      canCopy: dayRows.length > 0 && !hasInvalidRow,
    }
  }),
)

function toggleDay(weekday: number, open: boolean) {
  copyStatusMessage.value = ''
  if (!open) {
    const current = rows.value.filter(row => row.weekday === weekday)
    if (current.length > 0) {
      snapshots.set(weekday, current.map(row => ({ opensMin: row.opensMin, closesMin: row.closesMin })))
    }
    if (openCopyWeekday.value === weekday) {
      openCopyWeekday.value = null
    }
    commitRows(rows.value.filter(row => row.weekday !== weekday))
    return
  }

  const saved = snapshots.get(weekday)
  const restored: HoursRow[] = saved && saved.length > 0
    ? saved.map(interval => ({
        uid: allocateUid(),
        weekday,
        opensMin: interval.opensMin,
        closesMin: interval.closesMin,
      }))
    : [{
        uid: allocateUid(),
        weekday,
        opensMin: DEFAULT_OPENS_MIN,
        closesMin: DEFAULT_CLOSES_MIN,
      }]

  commitRows([...rows.value.filter(row => row.weekday !== weekday), ...restored])
}

function addInterval(weekday: number) {
  copyStatusMessage.value = ''
  const existing = rows.value.filter(row => row.weekday === weekday)
  let opensMin = DEFAULT_OPENS_MIN
  let closesMin = DEFAULT_CLOSES_MIN

  if (existing.length > 0) {
    const validCloses = existing
      .map(row => row.closesMin)
      .filter((min): min is number => min !== null && min < MINUTES_PER_DAY)
    const latestClose = validCloses.length > 0 ? Math.max(...validCloses) : null
    if (latestClose !== null && latestClose + 60 <= 22 * 60) {
      opensMin = latestClose + 60
      closesMin = Math.min(opensMin + 4 * 60, 23 * 60)
    }
  }

  commitRows([
    ...rows.value,
    { uid: allocateUid(), weekday, opensMin, closesMin },
  ])
}

function removeInterval(uid: number) {
  copyStatusMessage.value = ''
  const target = rows.value.find(row => row.uid === uid)
  const next = rows.value.filter(row => row.uid !== uid)
  if (target && !next.some(row => row.weekday === target.weekday) && openCopyWeekday.value === target.weekday) {
    openCopyWeekday.value = null
  }
  commitRows(next)
}

function updateInterval(uid: number, field: 'opensMin' | 'closesMin', rawValue: string) {
  copyStatusMessage.value = ''
  const parsed = parseTimeToMinutes(rawValue)
  const next = rows.value.map(row => (row.uid === uid ? { ...row, [field]: parsed } : row))
  commitRows(next)

  const updated = next.find(row => row.uid === uid)
  if (updated && openCopyWeekday.value === updated.weekday && validation.value.invalidDays.has(updated.weekday)) {
    openCopyWeekday.value = null
  }
}

function toggleCopyMenu(weekday: number) {
  openCopyWeekday.value = openCopyWeekday.value === weekday ? null : weekday
}

function closeCopyMenu() {
  openCopyWeekday.value = null
}

function copyToDays(sourceWeekday: number, sourceLabel: string, targetWeekdays: number[], summaryLabel: string) {
  const hasSourceRows = rows.value.some(row => row.weekday === sourceWeekday)
  if (!hasSourceRows || validation.value.invalidDays.has(sourceWeekday)) return

  const next = copyDaySchedule(rows.value, sourceWeekday, targetWeekdays, allocateUid)
  commitRows(next)
  openCopyWeekday.value = null
  copyStatusMessage.value = `Horario del ${sourceLabel} copiado a ${summaryLabel}.`
}

function focusFirstInvalid() {
  const target = fieldsetRef.value?.querySelector<HTMLElement>('[aria-invalid="true"]')
  if (!target) return
  target.focus()
  target.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

defineExpose({ focusFirstInvalid })
</script>

<template>
  <fieldset ref="fieldset" class="flex flex-col gap-3">
    <legend class="section-title mb-2">
      Horario de atención
    </legend>
    <p class="text-description">
      Horas locales del salón. Puedes agregar más de un intervalo por día (p. ej. para la comida) o copiar el horario de un día a otros.
    </p>

    <div
      role="status"
      aria-live="polite"
      :class="copyStatusMessage ? 'rounded-field border border-primary/30 bg-base-200 px-3 py-2 text-sm text-base-content' : 'sr-only'"
    >
      {{ copyStatusMessage }}
    </div>

    <p v-if="validation.globalError" class="text-sm text-error" role="alert">
      {{ validation.globalError }}
    </p>

    <SettingsHoursDayRow
      v-for="day in byDay"
      :key="day.weekday"
      :weekday="day.weekday"
      :label="day.label"
      :rows="day.rows"
      :row-errors="validation.rowErrors"
      :can-copy="day.canCopy"
      :copy-menu-open="openCopyWeekday === day.weekday"
      @toggle-day="open => toggleDay(day.weekday, open)"
      @add-interval="addInterval(day.weekday)"
      @remove-interval="removeInterval"
      @update-interval="updateInterval"
      @toggle-copy-menu="toggleCopyMenu(day.weekday)"
      @close-copy-menu="closeCopyMenu"
      @copy-to-days="(targets, summary) => copyToDays(day.weekday, day.label, targets, summary)"
    />
  </fieldset>
</template>
