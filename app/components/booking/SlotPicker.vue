<script setup lang="ts">
import type { AvailabilityDto } from '#shared/types'

const props = defineProps<{ availability: AvailabilityDto }>()
const selected = defineModel<string | null>({ default: null })

const dayIndex = ref(Math.max(0, props.availability.days.findIndex(d => d.slots.length > 0)))
watch(() => props.availability, (a) => {
  dayIndex.value = Math.max(0, a.days.findIndex(d => d.slots.length > 0))
})
const day = computed(() => props.availability.days[dayIndex.value])
</script>

<template>
  <div class="flex flex-col gap-4">
    <div role="tablist" aria-label="Días disponibles" class="flex gap-2 overflow-x-auto pb-1">
      <button
        v-for="(d, i) in availability.days"
        :key="d.date"
        type="button"
        role="tab"
        :aria-selected="i === dayIndex"
        :class="['btn flex-col gap-0 h-auto py-2 min-w-20', i === dayIndex ? 'btn-primary' : 'btn-outline']"
        :disabled="!d.slots.length"
        @click="dayIndex = i"
      >
        <span class="text-xs capitalize">{{ formatDateKey(d.date, { weekday: 'short' }) }}</span>
        <span class="text-lg font-bold">{{ formatDateKey(d.date, { day: 'numeric' }) }}</span>
        <span class="text-xs">{{ formatDateKey(d.date, { month: 'short' }) }}</span>
        <span class="sr-only">{{ d.slots.length ? `${d.slots.length} horarios` : 'sin horarios' }}</span>
      </button>
    </div>
    <fieldset v-if="day" role="tabpanel">
      <legend class="mb-2 font-semibold capitalize">
        {{ formatDateKey(day.date) }}
      </legend>
      <p v-if="!day.slots.length" class="text-description">
        No hay horarios disponibles este día.
      </p>
      <div v-else class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
        <label v-for="slot in day.slots" :key="slot.start" :class="['btn has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-primary', selected === slot.start ? 'btn-primary' : 'btn-outline']">
          <input v-model="selected" type="radio" name="slot" class="sr-only" :value="slot.start">
          {{ formatTime(slot.start, availability.timezone) }}
        </label>
      </div>
    </fieldset>
  </div>
</template>
