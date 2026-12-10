<script setup lang="ts">
import type { SaleDto } from '#shared/types'
import { minorToDecimal } from '#shared/money'

const props = defineProps<{ sale?: SaleDto | null, defaultCurrency: string, defaultDate: string, submitLabel: string }>()
const emit = defineEmits<{ saved: [SaleDto] }>()

const form = reactive({ saleDate: '', description: '', amount: '', currency: '', clientName: '' })
function reset() {
  const s = props.sale
  Object.assign(form, s
    ? { saleDate: s.saleDate, description: s.description, amount: minorToDecimal(s.amountMinor, s.currency), currency: s.currency, clientName: s.clientName ?? '' }
    : { saleDate: props.defaultDate, description: '', amount: '', currency: props.defaultCurrency, clientName: '' })
}
watch(() => props.sale, reset, { immediate: true })

const pending = ref(false)
const error = ref<string | null>(null)
const errors = ref<Record<string, string>>({})
const uid = useId()

async function submit() {
  pending.value = true
  error.value = null
  errors.value = {}
  try {
    const body = { ...form, clientName: form.clientName || null }
    const saved = props.sale
      ? await $fetch<SaleDto>(`/api/sales/${props.sale.id}`, { method: 'PATCH', body })
      : await $fetch<SaleDto>('/api/sales', { method: 'POST', body })
    emit('saved', saved)
    if (!props.sale) reset()
  }
  catch (err) {
    errors.value = fieldErrors(err)
    error.value = errorMessage(err, 'No se pudo guardar la venta.')
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <form class="grid gap-3 sm:grid-cols-2" novalidate @submit.prevent="submit">
    <label class="flex flex-col gap-1">
      <span class="text-sm font-medium">Fecha</span>
      <input v-model="form.saleDate" type="date" class="input w-full" required :aria-invalid="!!errors.saleDate" :aria-describedby="errors.saleDate ? `${uid}-date` : undefined">
      <span v-if="errors.saleDate" :id="`${uid}-date`" class="text-sm text-error">{{ errors.saleDate }}</span>
    </label>
    <div class="grid grid-cols-[1fr_6rem] gap-2">
      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium">Monto</span>
        <input v-model="form.amount" type="text" inputmode="decimal" autocomplete="off" class="input w-full tabular-nums" placeholder="350.00" required :aria-invalid="!!errors.amount" :aria-describedby="errors.amount ? `${uid}-amount` : undefined">
        <span v-if="errors.amount" :id="`${uid}-amount`" class="text-sm text-error">{{ errors.amount }}</span>
      </label>
      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium">Moneda</span>
        <input v-model="form.currency" maxlength="3" class="input w-full uppercase" required>
      </label>
    </div>
    <label class="flex flex-col gap-1 sm:col-span-2">
      <span class="text-sm font-medium">Descripción</span>
      <input v-model="form.description" maxlength="500" class="input w-full" placeholder="Uñas acrílicas + diseño" required :aria-invalid="!!errors.description" :aria-describedby="errors.description ? `${uid}-desc` : undefined">
      <span v-if="errors.description" :id="`${uid}-desc`" class="text-sm text-error">{{ errors.description }}</span>
    </label>
    <label class="flex flex-col gap-1 sm:col-span-2">
      <span class="text-sm font-medium">Cliente (opcional)</span>
      <input v-model="form.clientName" maxlength="120" class="input w-full" autocomplete="off">
    </label>
    <p v-if="error" class="alert alert-error alert-soft sm:col-span-2" role="alert">
      {{ error }}
    </p>
    <div class="sm:col-span-2">
      <button type="submit" class="btn btn-primary" :disabled="pending">
        <span v-if="pending" class="loading loading-spinner" aria-hidden="true" />{{ submitLabel }}
      </button>
    </div>
  </form>
</template>
