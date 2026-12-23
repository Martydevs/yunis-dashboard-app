<script setup lang="ts">
import { ExternalLink, Eye, EyeOff, Pencil } from '@lucide/vue'
import type { DesignDto } from '#shared/types'

definePageMeta({ layout: 'panel', middleware: 'staff', roles: ['admin'] })
useSeoMeta({ title: 'Diseños', robots: 'noindex' })

const { data, status, error, refresh } = await useFetch<{ items: DesignDto[] }>('/api/admin/designs', { key: 'admin-designs' })

const notice = ref<{ kind: 'success' | 'error', text: string } | null>(null)
const editing = ref<DesignDto | null>(null)
const editOpen = ref(false)
const toggling = ref<string | null>(null)

async function onCreated(d: DesignDto) {
  notice.value = { kind: 'success', text: `"${d.title}" se guardó como borrador. Publícalo para mostrarlo en el catálogo.` }
  await refresh()
}
async function onEdited() {
  editOpen.value = false
  notice.value = { kind: 'success', text: 'Diseño actualizado.' }
  await refresh()
}
function openEdit(d: DesignDto) {
  editing.value = d
  editOpen.value = true
}
async function togglePublished(d: DesignDto) {
  toggling.value = d.id
  notice.value = null
  try {
    await $fetch(`/api/admin/designs/${d.id}/publish`, { method: 'POST', body: { published: !d.published } })
    notice.value = { kind: 'success', text: d.published ? `"${d.title}" ya no es público.` : `"${d.title}" está publicado.` }
  }
  catch (err) {
    notice.value = { kind: 'error', text: errorMessage(err, 'No se pudo cambiar la publicación.') }
  }
  finally {
    toggling.value = null
    await refresh()
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="page-title">
          Diseños
        </h1>
        <p class="text-description">
          Los diseños nuevos se guardan como borrador. Solo los publicados aparecen en el catálogo público.
        </p>
      </div>
      <NuxtLink to="/catalogo" class="btn btn-ghost btn-sm" target="_blank">
        <ExternalLink aria-hidden="true" />Ver catálogo público
      </NuxtLink>
    </div>

    <section class="surface-panel p-4 sm:p-5" aria-labelledby="nuevo-diseno">
      <h2 id="nuevo-diseno" class="section-title mb-3">
        Nuevo diseño
      </h2>
      <DesignsDesignForm @saved="onCreated" />
    </section>

    <p v-if="notice" :class="['alert alert-soft', notice.kind === 'success' ? 'alert-success' : 'alert-error']" :role="notice.kind === 'error' ? 'alert' : 'status'">
      {{ notice.text }}
    </p>

    <div v-if="error" class="alert alert-error alert-soft" role="alert">
      {{ errorMessage(error, 'No se pudieron cargar los diseños.') }}
    </div>
    <p v-else-if="status === 'pending' && !data" role="status">
      <span class="loading loading-spinner" aria-hidden="true" /> Cargando…
    </p>
    <p v-else-if="!data?.items.length" class="surface-muted p-6 text-center text-description">
      Aún no hay diseños.
    </p>
    <ul v-else class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <li v-for="d in data.items" :key="d.id" class="card surface-panel overflow-hidden">
        <figure class="aspect-[4/3] bg-base-200">
          <img :src="d.imageUrl" :alt="d.imageAlt" class="size-full object-cover" loading="lazy" decoding="async" width="400" height="300">
        </figure>
        <div class="card-body gap-2 p-4">
          <div class="flex items-start justify-between gap-2">
            <h3 class="font-semibold">
              {{ d.title }}
            </h3>
            <span :class="['badge', d.published ? 'badge-success' : 'badge-ghost']">{{ d.published ? 'Publicado' : 'Borrador' }}</span>
          </div>
          <p v-if="d.description" class="text-description line-clamp-2">
            {{ d.description }}
          </p>
          <div class="card-actions mt-auto justify-end">
            <button type="button" class="btn btn-ghost btn-sm" @click="openEdit(d)">
              <Pencil aria-hidden="true" />Editar<span class="sr-only"> {{ d.title }}</span>
            </button>
            <button type="button" :class="['btn btn-sm', d.published ? 'btn-outline' : 'btn-primary']" :disabled="toggling === d.id" @click="togglePublished(d)">
              <EyeOff v-if="d.published" aria-hidden="true" />
              <Eye v-else aria-hidden="true" />
              {{ d.published ? 'Despublicar' : 'Publicar' }}<span class="sr-only"> {{ d.title }}</span>
            </button>
          </div>
        </div>
      </li>
    </ul>

    <AppModalDialog v-model:open="editOpen" title="Editar diseño">
      <DesignsDesignForm v-if="editing" :design="editing" @saved="onEdited" />
    </AppModalDialog>
  </div>
</template>
