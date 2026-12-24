<script setup lang="ts">
import { Copy } from '@lucide/vue'
import { WEEKDAY_ORDER, WORKWEEK_DAYS } from '~/utils/business-hours'
import { WEEKDAYS } from '~/utils/datetime'

const props = defineProps<{
  sourceWeekday: number
  sourceLabel: string
  disabled: boolean
  isOpen: boolean
}>()

const emit = defineEmits<{
  toggle: []
  close: []
  apply: [targetWeekdays: number[], summaryLabel: string]
}>()

const selectedDays = ref<number[]>([])
const rootRef = useTemplateRef<HTMLElement>('root')
const triggerRef = useTemplateRef<HTMLButtonElement>('trigger')
const workweekBtnRef = useTemplateRef<HTMLButtonElement>('workweekBtn')

const menuId = computed(() => `hours-copy-menu-${props.sourceWeekday}`)
const targetOptions = computed(() =>
  WEEKDAY_ORDER
    .filter(weekday => weekday !== props.sourceWeekday)
    .map(weekday => ({ weekday, label: WEEKDAYS[weekday] })),
)

function closeAndRestoreFocus() {
  emit('close')
  nextTick(() => {
    triggerRef.value?.focus()
  })
}

function applyWorkweek() {
  emit('apply', [...WORKWEEK_DAYS], 'Lunes–Viernes')
}

function applyAllDays() {
  emit('apply', [...WEEKDAY_ORDER], 'todos los días')
}

function applySelected() {
  const ordered = WEEKDAY_ORDER.filter(weekday => selectedDays.value.includes(weekday))
  if (ordered.length === 0) return
  const labels = ordered.map(weekday => WEEKDAYS[weekday])
  const summary = labels.length > 1
    ? `${labels.slice(0, -1).join(', ')} y ${labels.at(-1)}`
    : labels[0]!
  emit('apply', ordered, summary)
}

watch(
  () => props.isOpen,
  (open, _prev, onCleanup) => {
    if (!open) return
    selectedDays.value = []

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeAndRestoreFocus()
      }
    }

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (rootRef.value && target && !rootRef.value.contains(target)) {
        emit('close')
      }
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    onCleanup(() => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
    })

    nextTick(() => {
      workweekBtnRef.value?.focus()
    })
  },
)
</script>

<template>
  <div ref="root" class="relative">
    <button
      ref="trigger"
      type="button"
      class="btn btn-ghost btn-sm"
      :disabled="disabled"
      :title="disabled ? 'Corrige los errores de este día para copiar su horario' : undefined"
      aria-haspopup="true"
      :aria-expanded="isOpen"
      :aria-controls="menuId"
      @click="emit('toggle')"
    >
      <Copy class="size-4 shrink-0" aria-hidden="true" />
      Copiar horario<span class="sr-only"> del {{ sourceLabel }}</span>
    </button>

    <div
      v-if="isOpen"
      :id="menuId"
      role="region"
      :aria-label="`Copiar horario del ${sourceLabel}`"
      class="mt-2 w-full rounded-box border border-base-300 bg-base-100 p-3 shadow-lg sm:absolute sm:left-0 sm:top-full sm:z-20 sm:mt-1.5 sm:w-72"
    >
      <div class="flex flex-col gap-1">
        <button
          ref="workweekBtn"
          type="button"
          class="btn btn-ghost btn-sm justify-start"
          @click="applyWorkweek"
        >
          Lunes a viernes
        </button>
        <button
          type="button"
          class="btn btn-ghost btn-sm justify-start"
          @click="applyAllDays"
        >
          Todos los días
        </button>
      </div>

      <hr class="my-2.5 border-base-300">

      <p class="mb-2 text-xs font-semibold text-muted-content">
        O elige días específicos
      </p>
      <div class="grid grid-cols-2 gap-1.5">
        <label
          v-for="option in targetOptions"
          :key="option.weekday"
          class="flex cursor-pointer items-center gap-2 rounded-field px-1.5 py-1 text-sm hover:bg-base-200"
        >
          <input
            v-model="selectedDays"
            type="checkbox"
            class="checkbox checkbox-xs checkbox-primary"
            :value="option.weekday"
          >
          <span>{{ option.label }}</span>
        </label>
      </div>

      <div class="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          class="btn btn-ghost btn-xs"
          @click="closeAndRestoreFocus"
        >
          Cancelar
        </button>
        <button
          type="button"
          class="btn btn-primary btn-xs"
          :disabled="selectedDays.length === 0"
          @click="applySelected"
        >
          Aplicar
        </button>
      </div>
    </div>
  </div>
</template>
