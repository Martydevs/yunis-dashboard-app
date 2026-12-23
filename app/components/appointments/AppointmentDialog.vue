<script setup lang="ts">
import { Check } from '@lucide/vue'
import type { AppointmentDto } from '#shared/types'

const props = defineProps<{ appointment: AppointmentDto | null, timezone: string, busy: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{
  confirm: [id: string]
  cancel: [id: string]
  save: [id: string, body: { startsAt?: string, endsAt?: string, clientName?: string, notes?: string }]
}>()

const form = reactive({ start: '', end: '', clientName: '', notes: '' })
const localError = ref<string | null>(null)

watch(() => [props.appointment, open.value] as const, ([a, isOpen]) => {
  if (!a || !isOpen) return
  form.start = isoToSalonInput(a.startsAt, props.timezone)
  form.end = isoToSalonInput(a.endsAt, props.timezone)
  form.clientName = a.clientName
  form.notes = a.notes
  localError.value = null
}, { immediate: true })

const editable = computed(() => props.appointment && props.appointment.status !== 'cancelled')

function save() {
  const a = props.appointment
  if (!a) return
  const startsAt = salonInputToIso(form.start, props.timezone)
  const endsAt = salonInputToIso(form.end, props.timezone)
  if (!startsAt || !endsAt || endsAt <= startsAt) {
    localError.value = 'Revisa el inicio y el fin.'
    return
  }
  const moved = startsAt !== a.startsAt || endsAt !== a.endsAt
  emit('save', a.id, {
    ...(moved ? { startsAt, endsAt } : {}),
    clientName: form.clientName.trim() || undefined,
    notes: form.notes,
  })
}
</script>

<template>
  <AppModalDialog v-model:open="open" title="Detalle de la cita">
    <template v-if="appointment">
      <div class="flex flex-wrap items-center gap-2">
        <span :class="['badge', STATUS_BADGES[appointment.status]]">{{ STATUS_LABELS[appointment.status] }}</span>
        <span v-if="appointment.clientEmail" class="text-description">{{ appointment.clientEmail }}</span>
        <span v-if="appointment.designTitle" class="badge badge-secondary">Diseño: {{ appointment.designTitle }}</span>
      </div>
      <p class="capitalize">
        {{ formatDateTime(appointment.startsAt, timezone) }} – {{ formatTime(appointment.endsAt, timezone) }}
      </p>
      <form v-if="editable" class="flex flex-col gap-3" @submit.prevent="save">
        <label class="flex flex-col gap-1">
          <span class="text-sm font-medium">Nombre</span>
          <input v-model="form.clientName" class="input w-full" maxlength="120" required>
        </label>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="flex flex-col gap-1">
            <span class="text-sm font-medium">Inicio ({{ timezone }})</span>
            <input v-model="form.start" type="datetime-local" class="input w-full" required>
          </label>
          <label class="flex flex-col gap-1">
            <span class="text-sm font-medium">Fin</span>
            <input v-model="form.end" type="datetime-local" class="input w-full" required>
          </label>
        </div>
        <label class="flex flex-col gap-1">
          <span class="text-sm font-medium">Notas</span>
          <textarea v-model="form.notes" class="textarea w-full" rows="2" maxlength="1000" />
        </label>
        <p v-if="localError" class="text-sm text-error" role="alert">
          {{ localError }}
        </p>
        <div class="flex flex-wrap gap-2">
          <button type="submit" class="btn btn-primary" :disabled="busy">
            Guardar cambios
          </button>
          <button v-if="appointment.status === 'pending'" type="button" class="btn btn-success" :disabled="busy" @click="emit('confirm', appointment.id)">
            <Check aria-hidden="true" />Confirmar
          </button>
          <button type="button" class="btn btn-error btn-outline ml-auto" :disabled="busy" @click="emit('cancel', appointment.id)">
            Cancelar cita
          </button>
        </div>
      </form>
      <p v-else class="text-description">
        Las citas canceladas se conservan en el historial y no pueden modificarse.
      </p>
    </template>
  </AppModalDialog>
</template>
