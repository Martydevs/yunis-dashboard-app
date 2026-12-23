<script setup lang="ts">
import { Plus, Trash2 } from '@lucide/vue'
import type { BusinessHoursDto } from '#shared/types'

const hours = defineModel<BusinessHoursDto[]>({ required: true })

const toTime = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const toMin = (value: string) => {
  const [h, m] = value.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

// Monday first for a Mexican week.
const order = [1, 2, 3, 4, 5, 6, 0]
const byDay = computed(() => order.map(weekday => ({
  weekday,
  label: WEEKDAYS[weekday],
  items: hours.value.map((h, index) => ({ ...h, index })).filter(h => h.weekday === weekday),
})))

function add(weekday: number) {
  hours.value = [...hours.value, { weekday, opensMin: 10 * 60, closesMin: 19 * 60 }]
}
function remove(index: number) {
  hours.value = hours.value.filter((_, i) => i !== index)
}
function update(index: number, key: 'opensMin' | 'closesMin', value: string) {
  hours.value = hours.value.map((h, i) => (i === index ? { ...h, [key]: toMin(value) } : h))
}
</script>

<template>
  <fieldset class="flex flex-col gap-3">
    <legend class="section-title mb-2">
      Horario de atención
    </legend>
    <p class="text-description">
      Horas locales del salón. Puedes agregar más de un intervalo por día (p. ej. para la comida). Los días sin intervalos se consideran cerrados.
    </p>
    <div v-for="day in byDay" :key="day.weekday" class="surface-muted flex flex-col gap-2 p-3 sm:flex-row sm:items-start">
      <span class="w-28 shrink-0 pt-2 font-semibold">{{ day.label }}</span>
      <div class="flex flex-1 flex-col gap-2">
        <p v-if="!day.items.length" class="pt-2 text-description">
          Cerrado
        </p>
        <div v-for="item in day.items" :key="item.index" class="flex flex-wrap items-center gap-2">
          <label class="input input-sm w-36">
            <span class="label">Abre</span>
            <input type="time" step="900" :value="toTime(item.opensMin)" :aria-label="`${day.label}: hora de apertura`" @change="update(item.index, 'opensMin', ($event.target as HTMLInputElement).value)">
          </label>
          <label class="input input-sm w-36">
            <span class="label">Cierra</span>
            <input type="time" step="900" :value="toTime(item.closesMin)" :aria-label="`${day.label}: hora de cierre`" @change="update(item.index, 'closesMin', ($event.target as HTMLInputElement).value)">
          </label>
          <button type="button" class="btn btn-ghost btn-sm btn-square" :aria-label="`Quitar intervalo del ${day.label}`" @click="remove(item.index)">
            <Trash2 aria-hidden="true" />
          </button>
        </div>
      </div>
      <button type="button" class="btn btn-ghost btn-sm self-start" @click="add(day.weekday)">
        <Plus aria-hidden="true" />Intervalo<span class="sr-only"> para {{ day.label }}</span>
      </button>
    </div>
  </fieldset>
</template>
