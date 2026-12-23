<script setup lang="ts">
import { Plus } from '@lucide/vue'

definePageMeta({ layout: 'panel', middleware: 'staff', roles: ['admin'] })
useSeoMeta({ title: 'Citas', robots: 'noindex' })

const salonFetch = useSalon()
const staff = useStaffAppointments()
const { list, pending, feedback, busy } = staff
const [{ data: salon }] = await Promise.all([salonFetch, list, pending])

const tz = computed(() => salon.value?.timezone ?? 'America/Monterrey')
const hourBounds = computed(() => {
  const hours = salon.value?.hours ?? []
  if (!hours.length) return { start: 8, end: 21 }
  return {
    start: Math.max(0, Math.floor(Math.min(...hours.map(h => h.opensMin)) / 60) - 1),
    end: Math.min(24, Math.ceil(Math.max(...hours.map(h => h.closesMin)) / 60) + 1),
  }
})
const today = new Date()

const all = computed(() => list.data.value?.items ?? [])
const selectedId = ref<string | null>(null)
const selected = computed(() => all.value.find(a => a.id === selectedId.value) ?? pending.data.value?.items.find(a => a.id === selectedId.value) ?? null)
const detailOpen = ref(false)
const createOpen = ref(false)
const createInitial = ref<{ startsAt: string, endsAt: string } | null>(null)

function openDetail(id: string) {
  selectedId.value = id
  detailOpen.value = true
}
function openCreate(range: { startsAt: string, endsAt: string } | null = null) {
  createInitial.value = range
  createOpen.value = true
}
async function onConfirm(id: string) {
  await staff.confirm(id)
  detailOpen.value = false
}
async function onCancel(id: string) {
  if (!window.confirm('¿Cancelar esta cita? Quedará en el historial como cancelada.')) return
  await staff.cancel(id)
  detailOpen.value = false
}
async function onSave(id: string, body: Parameters<typeof staff.update>[1]) {
  if (await staff.update(id, body)) detailOpen.value = false
}
async function onCreate(body: Parameters<typeof staff.create>[0]) {
  if (await staff.create(body)) createOpen.value = false
}
async function onMove(p: { id: string, startsAt: string, endsAt: string, done: (ok: boolean) => void }) {
  const ok = await staff.update(p.id, { startsAt: p.startsAt, endsAt: p.endsAt })
  p.done(Boolean(ok))
}

const upcomingList = computed(() => all.value
  .filter(a => new Date(a.endsAt).getTime() >= Date.now())
  .slice(0, 50))
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="page-title">
          Citas
        </h1>
        <p class="text-description">
          Horario de {{ tz }}. Arrastra para reprogramar; el servidor valida horario, cierres y traslapes.
        </p>
      </div>
      <button type="button" class="btn btn-primary" @click="openCreate()">
        <Plus aria-hidden="true" />Nueva cita
      </button>
    </div>

    <div aria-live="polite">
      <p v-if="feedback" :class="['alert alert-soft', feedback.kind === 'success' ? 'alert-success' : 'alert-error']" :role="feedback.kind === 'error' ? 'alert' : 'status'">
        {{ feedback.text }}
      </p>
    </div>

    <div v-if="pending.error.value" class="alert alert-error alert-soft" role="alert">
      {{ errorMessage(pending.error.value, 'No se pudieron cargar las solicitudes.') }}
    </div>
    <AppointmentsPendingRequests
      v-else
      :items="pending.data.value?.items ?? []"
      :timezone="tz"
      :busy="busy"
      @confirm="onConfirm"
      @cancel="onCancel"
      @open="openDetail"
    />

    <section class="surface-panel p-2 sm:p-4" aria-labelledby="calendario-titulo">
      <h2 id="calendario-titulo" class="sr-only">
        Calendario de citas
      </h2>
      <div v-if="list.error.value" class="alert alert-error alert-soft" role="alert">
        {{ errorMessage(list.error.value, 'No se pudieron cargar las citas.') }}
        <button type="button" class="btn btn-sm" @click="() => staff.reload()">
          Reintentar
        </button>
      </div>
      <div v-else class="h-[70vh] min-h-[520px]">
        <ClientOnly>
          <LazyAppointmentsStaffCalendar
            :appointments="all"
            :timezone="tz"
            :date="today"
            :start-hour="hourBounds.start"
            :end-hour="hourBounds.end"
            :slot-minutes="salon?.appointmentMinutes ?? 60"
            @select="openDetail"
            @create="openCreate"
            @move="onMove"
            @range="staff.showRange"
          />
          <template #fallback>
            <div class="flex h-full items-center justify-center gap-2" role="status">
              <span class="loading loading-spinner" aria-hidden="true" />Cargando calendario…
            </div>
          </template>
        </ClientOnly>
      </div>
    </section>

    <section class="surface-panel p-4" aria-labelledby="lista-titulo">
      <h2 id="lista-titulo" class="section-title mb-3">
        Próximas citas (lista accesible)
      </h2>
      <p v-if="list.status.value === 'pending' && !list.data.value" role="status">
        <span class="loading loading-spinner loading-sm" aria-hidden="true" /> Cargando…
      </p>
      <p v-else-if="!upcomingList.length" class="text-description">
        No hay citas próximas en este periodo.
      </p>
      <ul v-else class="divide-y divide-base-300">
        <li v-for="a in upcomingList" :key="a.id" class="flex flex-wrap items-center gap-2 py-2">
          <button type="button" class="link link-hover flex-1 text-left" @click="openDetail(a.id)">
            <span class="capitalize">{{ formatDateTime(a.startsAt, tz, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) }}</span>
            — {{ a.clientName }}
          </button>
          <span :class="['badge badge-sm', STATUS_BADGES[a.status]]">{{ STATUS_LABELS[a.status] }}</span>
        </li>
      </ul>
    </section>

    <AppointmentsAppointmentDialog
      v-model:open="detailOpen"
      :appointment="selected"
      :timezone="tz"
      :busy="busy"
      @confirm="onConfirm"
      @cancel="onCancel"
      @save="onSave"
    />
    <AppointmentsCreateAppointmentDialog
      v-model:open="createOpen"
      :timezone="tz"
      :busy="busy"
      :initial="createInitial"
      @create="onCreate"
    />
  </div>
</template>
