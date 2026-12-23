<script setup lang="ts">
import { CalendarPlus, Sparkles } from '@lucide/vue'
import type { DesignDto, Paged } from '#shared/types'

useSeoMeta({
  title: 'Catálogo de diseños',
  description: 'Explora los diseños de uñas de Yunis Nails y solicita tu cita.',
})

const route = useRoute()
const page = computed(() => {
  const p = Number(route.query.pagina)
  return Number.isInteger(p) && p > 0 ? p : 1
})
// Server-rendered; the API and this page are served with Cache-Control: no-store.
const { data, status, error, refresh } = await useFetch<Paged<DesignDto>>('/api/catalog', { query: { page } })
const totalPages = computed(() => (data.value ? Math.max(1, Math.ceil(data.value.total / data.value.pageSize)) : 1))

function bookingLink(d: DesignDto) {
  return { path: '/reservar', query: { diseno: d.id, titulo: d.title } }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="page-title">
          Catálogo de diseños
        </h1>
        <p class="text-description">
          Inspírate y solicita tu cita con el diseño que más te guste. No necesitas cuenta para ver el catálogo.
        </p>
      </div>
      <NuxtLink to="/reservar" class="btn btn-primary">
        <CalendarPlus aria-hidden="true" />Solicitar cita
      </NuxtLink>
    </div>

    <div v-if="error" class="alert alert-error alert-soft" role="alert">
      No pudimos cargar el catálogo en este momento.
      <button type="button" class="btn btn-sm" @click="() => refresh()">
        Reintentar
      </button>
    </div>
    <p v-else-if="status === 'pending' && !data" role="status">
      <span class="loading loading-spinner" aria-hidden="true" /> Cargando diseños…
    </p>
    <div v-else-if="!data?.items.length" class="surface-muted flex flex-col items-center gap-3 p-10 text-center">
      <Sparkles class="size-10 text-primary" aria-hidden="true" />
      <p class="font-semibold">
        Pronto publicaremos nuestros diseños.
      </p>
      <p class="text-description">
        Mientras tanto, puedes solicitar tu cita y contarnos qué te gustaría.
      </p>
      <NuxtLink to="/reservar" class="btn btn-primary btn-sm">
        Solicitar cita
      </NuxtLink>
    </div>
    <ul v-else class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      <li v-for="d in data.items" :key="d.id">
        <article class="card surface-panel h-full overflow-hidden">
          <figure class="aspect-square bg-base-200">
            <img :src="d.imageUrl" :alt="d.imageAlt" class="size-full object-cover" loading="lazy" decoding="async" width="600" height="600">
          </figure>
          <div class="card-body gap-2 p-5">
            <h2 class="card-title text-lg">
              {{ d.title }}
            </h2>
            <p v-if="d.description" class="text-description">
              {{ d.description }}
            </p>
            <div class="card-actions mt-auto pt-2">
              <NuxtLink :to="bookingLink(d)" class="btn btn-primary btn-sm">
                Reservar con este diseño<span class="sr-only">: {{ d.title }}</span>
              </NuxtLink>
            </div>
          </div>
        </article>
      </li>
    </ul>

    <nav v-if="data && totalPages > 1" class="join self-center" aria-label="Paginación del catálogo">
      <NuxtLink v-if="page > 1" :to="{ query: { pagina: page - 1 } }" class="join-item btn">
        Anterior
      </NuxtLink>
      <span class="join-item btn btn-disabled" aria-current="page">Página {{ page }} de {{ totalPages }}</span>
      <NuxtLink v-if="page < totalPages" :to="{ query: { pagina: page + 1 } }" class="join-item btn">
        Siguiente
      </NuxtLink>
    </nav>
  </div>
</template>
