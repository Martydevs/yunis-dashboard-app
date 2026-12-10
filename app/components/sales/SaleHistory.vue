<script setup lang="ts">
import type { SaleAuditDto } from '#shared/types'
import { formatMinor } from '#shared/money'

const props = defineProps<{ saleId: string, timezone: string }>()
const { data, status, error } = await useFetch<{ items: SaleAuditDto[] }>(() => `/api/sales/${props.saleId}/audit`, { key: `sale-audit-${props.saleId}` })

const ACTIONS = { create: 'Registro', update: 'Corrección', void: 'Anulación' } as const
const FIELDS: Record<string, string> = { saleDate: 'Fecha', description: 'Descripción', amountMinor: 'Monto', currency: 'Moneda', clientName: 'Cliente', status: 'Estado', voidReason: 'Motivo' }

function show(key: string, value: unknown, snap: Record<string, unknown>) {
  if (value == null || value === '') return '—'
  if (key === 'amountMinor') return formatMinor(Number(value), String(snap.currency ?? 'MXN'))
  if (key === 'status') return value === 'void' ? 'Anulada' : 'Activa'
  return String(value)
}

function changes(entry: SaleAuditDto) {
  const keys = Object.keys(FIELDS)
  if (!entry.before) return keys.filter(k => entry.after[k] != null && entry.after[k] !== '').map(k => ({ key: k, from: null, to: show(k, entry.after[k], entry.after) }))
  return keys.filter(k => JSON.stringify(entry.before![k]) !== JSON.stringify(entry.after[k]))
    .map(k => ({ key: k, from: show(k, entry.before![k], entry.before!), to: show(k, entry.after[k], entry.after) }))
}
</script>

<template>
  <div>
    <p v-if="error" class="alert alert-error alert-soft" role="alert">
      {{ errorMessage(error, 'No se pudo cargar el historial.') }}
    </p>
    <p v-else-if="status === 'pending' && !data" role="status">
      <span class="loading loading-spinner loading-sm" aria-hidden="true" /> Cargando historial…
    </p>
    <ol v-else-if="data" class="flex flex-col gap-3">
      <li v-for="entry in data.items" :key="entry.id" class="surface-muted p-3">
        <p class="font-semibold">
          {{ ACTIONS[entry.action] }}
          <span class="text-description font-normal">· {{ entry.actorEmail }} · {{ formatDateTime(entry.createdAt, timezone, { dateStyle: 'medium', timeStyle: 'short' }) }}</span>
        </p>
        <ul class="mt-1 text-sm">
          <li v-for="c in changes(entry)" :key="c.key">
            <span class="font-medium">{{ FIELDS[c.key] }}:</span>
            <template v-if="c.from !== null">
              <del class="text-muted-content">{{ c.from }}</del> →
            </template>
            {{ c.to }}
          </li>
        </ul>
      </li>
    </ol>
  </div>
</template>
