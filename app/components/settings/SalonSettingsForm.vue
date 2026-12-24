<script setup lang="ts">
import type { SalonPublicDto } from '#shared/types'

const props = defineProps<{ initial: SalonPublicDto }>()
const emit = defineEmits<{ saved: [SalonPublicDto] }>()

const form = reactive({
  name: props.initial.name,
  timezone: props.initial.timezone,
  currency: props.initial.currency,
  appointmentMinutes: props.initial.appointmentMinutes,
  bookingHorizonDays: props.initial.bookingHorizonDays,
  hours: [...props.initial.hours],
})
watch(() => props.initial, (next) => {
  Object.assign(form, {
    name: next.name,
    timezone: next.timezone,
    currency: next.currency,
    appointmentMinutes: next.appointmentMinutes,
    bookingHorizonDays: next.bookingHorizonDays,
    hours: [...next.hours],
  })
})
const timezones = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [props.initial.timezone]

const pending = shallowRef(false)
const hoursValid = shallowRef(true)
const hoursFirstError = shallowRef<string | null>(null)
const hoursEditorRef = useTemplateRef<{ focusFirstInvalid: () => void }>('hoursEditor')
const message = ref<{ kind: 'success' | 'error', text: string } | null>(null)
const errors = ref<Record<string, string>>({})

function onHoursValidityChange(valid: boolean, firstError: string | null) {
  hoursValid.value = valid
  hoursFirstError.value = firstError
  if (valid && errors.value.hours) {
    const { hours: _removed, ...rest } = errors.value
    errors.value = rest
  }
}

async function save() {
  message.value = null
  errors.value = {}
  if (!hoursValid.value) {
    errors.value = { hours: hoursFirstError.value ?? 'Revisa los horarios marcados antes de guardar.' }
    message.value = { kind: 'error', text: 'Corrige los errores en el horario de atención antes de guardar.' }
    hoursEditorRef.value?.focusFirstInvalid()
    return
  }
  pending.value = true
  try {
    const saved = await $fetch<SalonPublicDto>('/api/admin/settings', { method: 'PUT', body: form })
    message.value = { kind: 'success', text: 'Ajustes guardados. Las citas existentes no se modificaron.' }
    emit('saved', saved)
  }
  catch (error) {
    errors.value = fieldErrors(error)
    message.value = { kind: 'error', text: errorMessage(error, 'No se pudieron guardar los ajustes.') }
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <form class="surface-panel flex flex-col gap-6 p-5" novalidate @submit.prevent="save">
    <div class="grid gap-4 sm:grid-cols-2">
      <label class="flex flex-col gap-1">
        <span class="font-medium">Nombre del salón</span>
        <input v-model="form.name" class="input w-full" required maxlength="120" :aria-invalid="!!errors.name">
        <span v-if="errors.name" class="text-sm text-error">{{ errors.name }}</span>
      </label>
      <label class="flex flex-col gap-1">
        <span class="font-medium">Zona horaria</span>
        <select v-model="form.timezone" class="select w-full" :aria-invalid="!!errors.timezone">
          <option v-for="tz in timezones" :key="tz" :value="tz">{{ tz }}</option>
        </select>
        <span v-if="errors.timezone" class="text-sm text-error">{{ errors.timezone }}</span>
      </label>
      <label class="flex flex-col gap-1">
        <span class="font-medium">Moneda (ISO 4217)</span>
        <input v-model="form.currency" class="input w-full uppercase" maxlength="3" required :aria-invalid="!!errors.currency">
        <span v-if="errors.currency" class="text-sm text-error">{{ errors.currency }}</span>
      </label>
      <label class="flex flex-col gap-1">
        <span class="font-medium">Duración de cita (minutos)</span>
        <input v-model.number="form.appointmentMinutes" type="number" min="15" max="480" step="5" class="input w-full" :aria-invalid="!!errors.appointmentMinutes">
        <span v-if="errors.appointmentMinutes" class="text-sm text-error">{{ errors.appointmentMinutes }}</span>
      </label>
      <label class="flex flex-col gap-1">
        <span class="font-medium">Días hacia adelante para reservar</span>
        <input v-model.number="form.bookingHorizonDays" type="number" min="1" max="365" class="input w-full">
      </label>
    </div>

    <SettingsHoursEditor
      ref="hoursEditor"
      v-model="form.hours"
      @validity-change="onHoursValidityChange"
    />
    <p v-if="errors.hours" class="text-sm text-error" role="alert">
      {{ errors.hours }}
    </p>

    <p v-if="message" :class="['alert alert-soft', message.kind === 'success' ? 'alert-success' : 'alert-error']" :role="message.kind === 'error' ? 'alert' : 'status'">
      {{ message.text }}
    </p>
    <div>
      <button type="submit" class="btn btn-primary" :disabled="pending">
        <span v-if="pending" class="loading loading-spinner" aria-hidden="true" />
        Guardar ajustes
      </button>
    </div>
  </form>
</template>
