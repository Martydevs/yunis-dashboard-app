<script setup lang="ts">
import { Check } from '@lucide/vue'
import type { AppointmentDto } from '#shared/types'

defineProps<{ items: AppointmentDto[], timezone: string, busy: boolean }>()
const emit = defineEmits<{ confirm: [id: string], cancel: [id: string], open: [id: string] }>()
</script>

<template>
  <section class="surface-panel flex flex-col gap-3 p-4" aria-labelledby="pendientes-titulo">
    <h2 id="pendientes-titulo" class="section-title">
      Solicitudes pendientes
      <span class="badge badge-warning ml-1">{{ items.length }}</span>
    </h2>
    <p v-if="!items.length" class="text-description">
      No hay solicitudes por confirmar.
    </p>
    <ul v-else class="flex flex-col divide-y divide-base-300">
      <li v-for="a in items" :key="a.id" class="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
        <div class="flex-1">
          <button type="button" class="link link-hover text-left font-semibold" @click="emit('open', a.id)">
            {{ a.clientName }}
          </button>
          <p class="text-sm capitalize">
            {{ formatDateTime(a.startsAt, timezone, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) }}
          </p>
          <p v-if="a.notes" class="text-description line-clamp-2">
            {{ a.notes }}
          </p>
        </div>
        <div class="flex gap-2">
          <button type="button" class="btn btn-success btn-sm" :disabled="busy" @click="emit('confirm', a.id)">
            <Check aria-hidden="true" />Confirmar<span class="sr-only"> solicitud de {{ a.clientName }}</span>
          </button>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="emit('cancel', a.id)">
            Rechazar<span class="sr-only"> solicitud de {{ a.clientName }}</span>
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>
