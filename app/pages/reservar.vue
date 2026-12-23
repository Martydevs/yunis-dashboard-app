<script setup lang="ts">
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import type { AppointmentDto, AvailabilityDto } from '#shared/types'

useSeoMeta({ title: 'Solicitar cita', description: 'Elige un horario disponible y solicita tu cita en Yunis Nails.' })

const route = useRoute()
const { user } = useCurrentUser()
const designId = computed(() => (typeof route.query.diseno === 'string' && /^[0-9a-f-]{36}$/i.test(route.query.diseno) ? route.query.diseno : null))
const designTitle = computed(() => (typeof route.query.titulo === 'string' ? route.query.titulo.slice(0, 120) : null))

const week = ref(0)
const offset = computed(() => week.value * 7)
// Weeks are anchored on the salon's local "today" by the server, not the browser clock.
const { data: availability, status, error, refresh } = await useFetch<AvailabilityDto>('/api/availability', {
  query: { offset, days: 7 },
})

const selected = ref<string | null>(null)
const notes = ref('')
const submitting = ref(false)
const submitError = ref<string | null>(null)
const created = ref<AppointmentDto | null>(null)

const signInLink = computed(() => ({ path: '/entrar', query: { redirect: route.fullPath } }))
const canSubmit = computed(() => user.value?.role === 'client')
const hasAnySlot = computed(() => availability.value?.days.some(d => d.slots.length) ?? false)

async function submit() {
  if (!selected.value) {
    submitError.value = 'Selecciona un horario.'
    return
  }
  submitting.value = true
  submitError.value = null
  try {
    created.value = await $fetch<AppointmentDto>('/api/appointments', {
      method: 'POST',
      body: { startsAt: selected.value, notes: notes.value, designId: designId.value },
    })
  }
  catch (err) {
    submitError.value = errorMessage(err, 'No se pudo enviar la solicitud.')
    await refresh()
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="mx-auto flex max-w-3xl flex-col gap-6">
    <div>
      <h1 class="page-title">
        Solicitar cita
      </h1>
      <p class="text-description">
        Elige un horario disponible. Tu solicitud queda <strong>pendiente</strong> hasta que el salón la confirme.
      </p>
      <p v-if="designTitle" class="mt-2 badge badge-secondary">
        Diseño: {{ designTitle }}
      </p>
    </div>

    <div v-if="created" class="alert alert-success flex-col items-start gap-3" role="status">
      <p class="font-semibold">
        ¡Solicitud enviada!
      </p>
      <p>
        Pediste el {{ formatDateTime(created.startsAt, availability?.timezone ?? 'America/Monterrey') }}.
        Está pendiente de confirmación; te avisaremos en "Mis citas".
      </p>
      <NuxtLink to="/mis-citas" class="btn btn-sm">
        Ver mis citas
      </NuxtLink>
    </div>

    <template v-else>
      <div v-if="error" class="alert alert-error alert-soft" role="alert">
        {{ errorMessage(error, 'No se pudo cargar la disponibilidad.') }}
        <button type="button" class="btn btn-sm" @click="() => refresh()">
          Reintentar
        </button>
      </div>
      <div v-else-if="status === 'pending' && !availability" role="status" class="flex items-center gap-2">
        <span class="loading loading-spinner" aria-hidden="true" />Cargando horarios…
      </div>
      <section v-else-if="availability" class="surface-panel flex flex-col gap-4 p-4 sm:p-6" aria-label="Horarios disponibles">
        <div class="flex items-center justify-between gap-2">
          <button type="button" class="btn btn-ghost btn-sm" :disabled="week === 0" @click="week--">
            <ChevronLeft aria-hidden="true" />Semana anterior
          </button>
          <span class="text-description">Horario de {{ availability.timezone }}</span>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="week >= 8" @click="week++">
            Semana siguiente<ChevronRight aria-hidden="true" />
          </button>
        </div>
        <p v-if="!hasAnySlot" class="surface-muted p-4 text-center text-description">
          No hay horarios disponibles esta semana. Prueba la siguiente.
        </p>
        <BookingSlotPicker v-else v-model="selected" :availability="availability" />
      </section>

      <form v-if="availability && hasAnySlot" class="surface-panel flex flex-col gap-4 p-4 sm:p-6" @submit.prevent="submit">
        <label class="flex flex-col gap-1">
          <span class="font-medium">Notas para el salón (opcional)</span>
          <textarea v-model="notes" class="textarea w-full" rows="3" maxlength="1000" placeholder="Diseño deseado, largo, alergias…" />
        </label>
        <p v-if="submitError" class="alert alert-error alert-soft" role="alert">
          {{ submitError }}
        </p>
        <div v-if="!user" class="alert alert-info alert-soft flex-wrap" role="status">
          <span>Para enviar tu solicitud necesitas iniciar sesión con tu cuenta.</span>
          <NuxtLink :to="signInLink" class="btn btn-sm btn-primary">
            Entrar para solicitar
          </NuxtLink>
        </div>
        <p v-else-if="!canSubmit" class="alert alert-warning alert-soft" role="status">
          Las solicitudes en línea son para clientes. Usa el calendario del panel para agendar.
        </p>
        <button v-else type="submit" class="btn btn-primary btn-lg" :disabled="submitting || !selected">
          <span v-if="submitting" class="loading loading-spinner" aria-hidden="true" />
          Enviar solicitud
        </button>
      </form>
    </template>
  </div>
</template>
