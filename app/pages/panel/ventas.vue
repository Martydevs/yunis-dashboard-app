<script setup lang="ts">
import type { Paged, SaleDto } from '#shared/types'
import { formatMinor } from '#shared/money'

definePageMeta({ layout: 'panel', middleware: 'staff', roles: ['admin', 'accountant'] })
useSeoMeta({ title: 'Ventas', robots: 'noindex' })

type SalesPage = Paged<SaleDto> & { totals: { currency: string, totalMinor: number, count: number }[] }

const filters = reactive({ from: '', to: '', status: 'all' as 'all' | 'active' | 'void' })
const applied = ref({ ...filters })
const page = ref(1)
const [{ data: salon }, { data, status, error, refresh }] = await Promise.all([
  useSalon(),
  useFetch<SalesPage>('/api/sales', {
    query: computed(() => ({ ...Object.fromEntries(Object.entries(applied.value).filter(([, v]) => v)), page: page.value })),
  }),
])
const tz = computed(() => salon.value?.timezone ?? 'America/Monterrey')
const currency = computed(() => salon.value?.currency ?? 'MXN')
const todayKey = computed(() => isoToSalonInput(new Date().toISOString(), tz.value).slice(0, 10))
const totalPages = computed(() => (data.value ? Math.max(1, Math.ceil(data.value.total / data.value.pageSize)) : 1))

function applyFilters() {
  page.value = 1
  applied.value = { ...filters }
}

const notice = ref<string | null>(null)
const editing = ref<SaleDto | null>(null)
const editOpen = ref(false)
const voiding = ref<SaleDto | null>(null)
const voidOpen = ref(false)
const voidReason = ref('')
const voidError = ref<string | null>(null)
const voidPending = ref(false)
const historyFor = ref<SaleDto | null>(null)
const historyOpen = ref(false)

async function onCreated(sale: SaleDto) {
  notice.value = `Venta registrada: ${formatMinor(sale.amountMinor, sale.currency)}.`
  await refresh()
}
async function onEdited() {
  editOpen.value = false
  notice.value = 'Venta corregida. El cambio quedó en el historial.'
  await refresh()
}
function openEdit(s: SaleDto) {
  editing.value = s
  editOpen.value = true
}
function openVoid(s: SaleDto) {
  voiding.value = s
  voidReason.value = ''
  voidError.value = null
  voidOpen.value = true
}
function openHistory(s: SaleDto) {
  historyFor.value = s
  historyOpen.value = true
}
async function confirmVoid() {
  if (!voiding.value) return
  voidPending.value = true
  voidError.value = null
  try {
    await $fetch(`/api/sales/${voiding.value.id}/void`, { method: 'POST', body: { reason: voidReason.value } })
    voidOpen.value = false
    notice.value = 'Venta anulada. El registro original se conserva.'
    await refresh()
  }
  catch (err) {
    voidError.value = errorMessage(err, 'No se pudo anular la venta.')
  }
  finally {
    voidPending.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div>
      <h1 class="page-title">
        Ventas
      </h1>
      <p class="text-description">
        Registro manual de ventas. No se procesa ningún pago ni operación bancaria.
      </p>
    </div>

    <section class="surface-panel flex flex-col gap-3 p-4 sm:p-5" aria-labelledby="nueva-venta">
      <h2 id="nueva-venta" class="section-title">
        Registrar venta
      </h2>
      <SalesSaleForm :default-currency="currency" :default-date="todayKey" submit-label="Registrar venta" @saved="onCreated" />
    </section>

    <p v-if="notice" class="alert alert-success alert-soft" role="status">
      {{ notice }}
    </p>

    <section class="flex flex-col gap-4" aria-labelledby="historial-ventas">
      <h2 id="historial-ventas" class="section-title">
        Historial
      </h2>
      <form class="flex flex-wrap items-end gap-3" @submit.prevent="applyFilters">
        <label class="flex flex-col gap-1">
          <span class="text-sm font-medium">Desde</span>
          <input v-model="filters.from" type="date" class="input">
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-sm font-medium">Hasta</span>
          <input v-model="filters.to" type="date" class="input">
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-sm font-medium">Estado</span>
          <select v-model="filters.status" class="select">
            <option value="all">Todas</option>
            <option value="active">Activas</option>
            <option value="void">Anuladas</option>
          </select>
        </label>
        <button type="submit" class="btn">
          <Icon name="lucide:filter" aria-hidden="true" />Filtrar
        </button>
      </form>

      <div v-if="data?.totals.length" class="flex flex-wrap gap-3" aria-label="Totales del periodo">
        <div v-for="t in data.totals" :key="t.currency" class="surface-muted px-4 py-3">
          <p class="text-description">
            Total activo ({{ t.count }} ventas)
          </p>
          <p class="numeric-value text-xl">
            {{ formatMinor(t.totalMinor, t.currency) }}
          </p>
        </div>
      </div>

      <div v-if="error" class="alert alert-error alert-soft" role="alert">
        {{ errorMessage(error, 'No se pudieron cargar las ventas.') }}
        <button type="button" class="btn btn-sm" @click="() => refresh()">
          Reintentar
        </button>
      </div>
      <p v-else-if="status === 'pending' && !data" role="status">
        <span class="loading loading-spinner" aria-hidden="true" /> Cargando ventas…
      </p>
      <p v-else-if="!data?.items.length" class="surface-muted p-6 text-center text-description">
        No hay ventas para estos filtros.
      </p>
      <ul v-else class="flex flex-col gap-2">
        <li v-for="s in data.items" :key="s.id" :class="['surface-panel flex flex-col gap-2 p-3 sm:flex-row sm:items-center', s.status === 'void' && 'bg-base-200/70']">
          <div class="flex-1">
            <p class="flex flex-wrap items-center gap-2">
              <span :class="['numeric-value text-lg', s.status === 'void' && 'line-through']">{{ formatMinor(s.amountMinor, s.currency) }}</span>
              <span v-if="s.status === 'void'" class="badge badge-error badge-soft">Anulada</span>
              <span class="text-description">{{ formatDateKey(s.saleDate, { day: 'numeric', month: 'short', year: 'numeric' }) }}</span>
            </p>
            <p>{{ s.description }}<span v-if="s.clientName" class="text-description"> · {{ s.clientName }}</span></p>
            <p v-if="s.status === 'void' && s.voidReason" class="text-sm text-description">
              Motivo: {{ s.voidReason }}
            </p>
          </div>
          <div class="flex flex-wrap gap-1">
            <button type="button" class="btn btn-ghost btn-sm" @click="openHistory(s)">
              <Icon name="lucide:history" aria-hidden="true" />Historial
            </button>
            <template v-if="s.status === 'active'">
              <button type="button" class="btn btn-ghost btn-sm" @click="openEdit(s)">
                <Icon name="lucide:pencil" aria-hidden="true" />Corregir
              </button>
              <button type="button" class="btn btn-ghost btn-sm text-error" @click="openVoid(s)">
                <Icon name="lucide:ban" aria-hidden="true" />Anular
              </button>
            </template>
          </div>
        </li>
      </ul>

      <nav v-if="data && totalPages > 1" class="join self-center" aria-label="Paginación de ventas">
        <button type="button" class="join-item btn" :disabled="page <= 1" @click="page--">
          Anterior
        </button>
        <span class="join-item btn btn-disabled" aria-current="page">Página {{ page }} de {{ totalPages }}</span>
        <button type="button" class="join-item btn" :disabled="page >= totalPages" @click="page++">
          Siguiente
        </button>
      </nav>
    </section>

    <AppModalDialog v-model:open="editOpen" title="Corregir venta">
      <SalesSaleForm v-if="editing" :sale="editing" :default-currency="currency" :default-date="todayKey" submit-label="Guardar corrección" @saved="onEdited" />
    </AppModalDialog>

    <AppModalDialog v-model:open="voidOpen" title="Anular venta">
      <form v-if="voiding" class="flex flex-col gap-3" @submit.prevent="confirmVoid">
        <p>
          Anularás {{ formatMinor(voiding.amountMinor, voiding.currency) }} — {{ voiding.description }}. El registro original se conserva en el historial.
        </p>
        <label class="flex flex-col gap-1">
          <span class="text-sm font-medium">Motivo</span>
          <textarea v-model="voidReason" class="textarea w-full" rows="2" minlength="3" maxlength="500" required />
        </label>
        <p v-if="voidError" class="text-sm text-error" role="alert">
          {{ voidError }}
        </p>
        <button type="submit" class="btn btn-error" :disabled="voidPending">
          Anular venta
        </button>
      </form>
    </AppModalDialog>

    <AppModalDialog v-model:open="historyOpen" title="Historial de la venta">
      <SalesSaleHistory v-if="historyFor && historyOpen" :sale-id="historyFor.id" :timezone="tz" />
    </AppModalDialog>
  </div>
</template>
