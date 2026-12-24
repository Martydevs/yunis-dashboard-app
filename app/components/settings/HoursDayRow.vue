<script setup lang="ts">
import { Plus, Trash2 } from '@lucide/vue'
import { formatMinutesToTime, type HoursRow, type HoursRowError } from '~/utils/business-hours'

const props = defineProps<{
  weekday: number
  label: string
  rows: readonly HoursRow[]
  rowErrors: Record<number, HoursRowError>
  canCopy: boolean
  copyMenuOpen: boolean
}>()

const emit = defineEmits<{
  toggleDay: [open: boolean]
  addInterval: []
  removeInterval: [uid: number]
  updateInterval: [uid: number, field: 'opensMin' | 'closesMin', value: string]
  toggleCopyMenu: []
  closeCopyMenu: []
  copyToDays: [targetWeekdays: number[], summaryLabel: string]
}>()

const isOpen = computed(() => props.rows.length > 0)

const cardClasses = computed(() =>
  isOpen.value
    ? 'surface-muted flex flex-col gap-3 p-3 md:flex-row md:items-start'
    : 'flex flex-col gap-2 rounded-box border border-dashed border-base-300 bg-base-100 p-3 md:flex-row md:items-center',
)
</script>

<template>
  <div :data-weekday="weekday" :class="cardClasses">
    <div class="flex items-center justify-between gap-3 md:w-44 md:shrink-0 md:justify-start md:pt-1">
      <label class="flex cursor-pointer items-center gap-2.5">
        <input
          type="checkbox"
          class="toggle toggle-sm toggle-primary shrink-0"
          :checked="isOpen"
          :aria-label="`Abierto el ${label}`"
          @change="emit('toggleDay', ($event.target as HTMLInputElement).checked)"
        >
        <span class="font-semibold" :class="isOpen ? 'text-base-content' : 'text-muted-content'">
          {{ label }}
        </span>
      </label>
    </div>

    <div class="flex min-w-0 flex-1 flex-col gap-2.5">
      <div v-if="!isOpen" class="flex items-center">
        <span class="rounded-full border border-base-300 bg-base-200 px-2.5 py-0.5 text-xs font-medium text-muted-content">
          Cerrado
        </span>
      </div>

      <template v-else>
        <div
          v-for="item in rows"
          :key="item.uid"
          :data-interval-uid="item.uid"
          class="flex flex-col gap-1"
        >
          <div class="flex flex-wrap items-center gap-2">
            <label
              class="input input-sm min-w-[13rem] flex-1 sm:w-52 sm:flex-none"
              :class="{ 'input-error': rowErrors[item.uid]?.opensInvalid }"
            >
              <span class="label shrink-0">Abre</span>
              <input
                type="time"
                step="900"
                class="min-w-0 flex-1"
                :value="formatMinutesToTime(item.opensMin)"
                :aria-label="`${label}: hora de apertura`"
                :aria-invalid="rowErrors[item.uid]?.opensInvalid ? 'true' : undefined"
                :aria-describedby="rowErrors[item.uid] ? `hours-error-${item.uid}` : undefined"
                @change="emit('updateInterval', item.uid, 'opensMin', ($event.target as HTMLInputElement).value)"
              >
            </label>

            <span class="hidden text-muted-content sm:inline" aria-hidden="true">–</span>

            <label
              class="input input-sm min-w-[13rem] flex-1 sm:w-52 sm:flex-none"
              :class="{ 'input-error': rowErrors[item.uid]?.closesInvalid }"
            >
              <span class="label shrink-0">Cierra</span>
              <input
                type="time"
                step="900"
                class="min-w-0 flex-1"
                :value="formatMinutesToTime(item.closesMin)"
                :aria-label="`${label}: hora de cierre`"
                :aria-invalid="rowErrors[item.uid]?.closesInvalid ? 'true' : undefined"
                :aria-describedby="rowErrors[item.uid] ? `hours-error-${item.uid}` : undefined"
                @change="emit('updateInterval', item.uid, 'closesMin', ($event.target as HTMLInputElement).value)"
              >
            </label>

            <button
              type="button"
              class="btn btn-ghost btn-sm btn-square shrink-0 hover:bg-error/10 hover:text-error"
              :aria-label="`Quitar intervalo del ${label}`"
              @click="emit('removeInterval', item.uid)"
            >
              <Trash2 class="size-4" aria-hidden="true" />
            </button>
          </div>

          <p v-if="rowErrors[item.uid]" :id="`hours-error-${item.uid}`" class="text-sm text-error">
            {{ rowErrors[item.uid]!.messages.join(' ') }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            @click="emit('addInterval')"
          >
            <Plus class="size-4 shrink-0" aria-hidden="true" />
            Agregar intervalo<span class="sr-only"> para {{ label }}</span>
          </button>

          <SettingsHoursCopyMenu
            :source-weekday="weekday"
            :source-label="label"
            :disabled="!canCopy"
            :is-open="copyMenuOpen"
            @toggle="emit('toggleCopyMenu')"
            @close="emit('closeCopyMenu')"
            @apply="(targets, summary) => emit('copyToDays', targets, summary)"
          />
        </div>
      </template>
    </div>
  </div>
</template>
