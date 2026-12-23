<script setup lang="ts">
import { CalendarClock, CalendarPlus } from '@lucide/vue'
import type { AppointmentDto } from '#shared/types'

definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Mis citas', robots: 'noindex' })

const [{ data, status, error, refresh }, { data: salon }] = await Promise.all([
  useFetch<{ items: AppointmentDto[] }>('/api/appointments/mine'),
  useSalon(),
])
const tz = computed(() => salon.value?.timezone ?? 'America/Monterrey')
const now = Date.now()
const upcoming = computed(() => (data.value?.items ?? []).filter(a => new Date(a.endsAt).getTime() >= now).reverse())
const past = computed(() => (data.value?.items ?? []).filter(a => new Date(a.endsAt).getTime() < now))
</script>

<template>
  <div class="mx-auto flex max-w-3xl flex-col gap-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="page-title">
          Mis citas
        </h1>
        <p class="text-description">
          Las solicitudes quedan pendientes hasta que el salón las confirme.
        </p>
      </div>
      <NuxtLink to="/reservar" class="btn btn-primary">
        <CalendarPlus aria-hidden="true" />Nueva solicitud
      </NuxtLink>
    </div>

    <div v-if="error" class="alert alert-error alert-soft" role="alert">
      {{ errorMessage(error, 'No se pudieron cargar tus citas.') }}
      <button type="button" class="btn btn-sm" @click="() => refresh()">
        Reintentar
      </button>
    </div>
    <p v-else-if="status === 'pending' && !data" role="status">
      <span class="loading loading-spinner" aria-hidden="true" /> Cargando…
    </p>
    <p v-else-if="!data?.items.length" class="surface-muted p-6 text-center text-description">
      Aún no tienes citas. <NuxtLink to="/catalogo" class="link link-primary">Explora el catálogo</NuxtLink> para inspirarte.
    </p>
    <template v-else>
      <section aria-labelledby="proximas">
        <h2 id="proximas" class="section-title mb-3">
          Próximas
        </h2>
        <p v-if="!upcoming.length" class="text-description">
          No tienes citas próximas.
        </p>
        <ul class="flex flex-col gap-3">
          <li v-for="a in upcoming" :key="a.id" class="surface-panel flex flex-wrap items-center gap-3 p-4">
            <CalendarClock class="size-6 text-primary" aria-hidden="true" />
            <div class="flex-1">
              <p class="font-semibold capitalize">
                {{ formatDateTime(a.startsAt, tz) }}
              </p>
              <p v-if="a.designTitle" class="text-description">
                Diseño: {{ a.designTitle }}
              </p>
            </div>
            <span :class="['badge', STATUS_BADGES[a.status]]">{{ STATUS_LABELS[a.status] }}</span>
          </li>
        </ul>
      </section>
      <section v-if="past.length" aria-labelledby="anteriores">
        <h2 id="anteriores" class="section-title mb-3">
          Anteriores
        </h2>
        <ul class="flex flex-col gap-2">
          <li v-for="a in past" :key="a.id" class="surface-muted flex flex-wrap items-center gap-3 p-3">
            <span class="flex-1 capitalize">{{ formatDateTime(a.startsAt, tz, { dateStyle: 'medium', timeStyle: 'short' }) }}</span>
            <span :class="['badge badge-sm', STATUS_BADGES[a.status]]">{{ STATUS_LABELS[a.status] }}</span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
