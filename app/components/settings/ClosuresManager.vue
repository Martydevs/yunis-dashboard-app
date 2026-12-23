<script setup lang="ts">
import { Plus, Trash2 } from '@lucide/vue'
import type { ClosureDto } from '#shared/types'

const props = defineProps<{ timezone: string }>()

const { data, status, error, refresh } = await useFetch<{ items: ClosureDto[] }>('/api/admin/closures', { key: 'admin-closures' })

const form = reactive({ startsAt: '', endsAt: '', reason: '' })
const pending = ref(false)
const message = ref<{ kind: 'success' | 'error', text: string } | null>(null)

async function add() {
  message.value = null
  const startsAt = salonInputToIso(form.startsAt, props.timezone)
  const endsAt = salonInputToIso(form.endsAt, props.timezone)
  if (!startsAt || !endsAt) {
    message.value = { kind: 'error', text: 'Indica inicio y fin del cierre.' }
    return
  }
  pending.value = true
  try {
    await $fetch('/api/admin/closures', { method: 'POST', body: { startsAt, endsAt, reason: form.reason } })
    Object.assign(form, { startsAt: '', endsAt: '', reason: '' })
    message.value = { kind: 'success', text: 'Cierre agregado. Las citas confirmadas existentes no se movieron; revísalas en el calendario.' }
    await refresh()
  }
  catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'No se pudo agregar el cierre.') }
  }
  finally {
    pending.value = false
  }
}

async function remove(item: ClosureDto) {
  message.value = null
  try {
    await $fetch(`/api/admin/closures/${item.id}`, { method: 'DELETE' })
    await refresh()
  }
  catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'No se pudo quitar el cierre.') }
  }
}
</script>

<template>
  <section class="surface-panel flex flex-col gap-4 p-5" aria-labelledby="cierres-titulo">
    <div>
      <h2 id="cierres-titulo" class="section-title">
        Cierres y días especiales
      </h2>
      <p class="text-description">
        Horas locales ({{ timezone }}). Un cierre bloquea nuevas solicitudes y confirmaciones; no cancela citas confirmadas.
      </p>
    </div>
    <form class="grid gap-3 sm:grid-cols-[1fr_1fr_1.5fr_auto] sm:items-end" @submit.prevent="add">
      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium">Inicio</span>
        <input v-model="form.startsAt" type="datetime-local" class="input w-full" required>
      </label>
      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium">Fin</span>
        <input v-model="form.endsAt" type="datetime-local" class="input w-full" required>
      </label>
      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium">Motivo (opcional)</span>
        <input v-model="form.reason" maxlength="200" class="input w-full" placeholder="Vacaciones, día festivo…">
      </label>
      <button type="submit" class="btn btn-primary" :disabled="pending">
        <Plus aria-hidden="true" />Agregar
      </button>
    </form>
    <p v-if="message" :class="['alert alert-soft', message.kind === 'success' ? 'alert-success' : 'alert-error']" :role="message.kind === 'error' ? 'alert' : 'status'">
      {{ message.text }}
    </p>
    <div v-if="error" class="alert alert-error alert-soft" role="alert">
      {{ errorMessage(error, 'No se pudieron cargar los cierres.') }}
    </div>
    <p v-else-if="status === 'pending' && !data" role="status">
      <span class="loading loading-spinner loading-sm" aria-hidden="true" /> Cargando…
    </p>
    <p v-else-if="!data?.items.length" class="text-description">
      No hay cierres programados.
    </p>
    <ul v-else class="divide-y divide-base-300">
      <li v-for="item in data.items" :key="item.id" class="flex flex-wrap items-center gap-2 py-2">
        <span class="flex-1">
          <span class="font-medium">{{ formatDateTime(item.startsAt, timezone, { dateStyle: 'medium', timeStyle: 'short' }) }}</span>
          –
          <span class="font-medium">{{ formatDateTime(item.endsAt, timezone, { dateStyle: 'medium', timeStyle: 'short' }) }}</span>
          <span v-if="item.reason" class="text-description"> · {{ item.reason }}</span>
        </span>
        <button type="button" class="btn btn-ghost btn-sm" @click="remove(item)">
          <Trash2 aria-hidden="true" />Quitar<span class="sr-only"> cierre</span>
        </button>
      </li>
    </ul>
  </section>
</template>
