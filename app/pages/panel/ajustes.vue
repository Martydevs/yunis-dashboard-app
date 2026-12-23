<script setup lang="ts">
import type { ClosureDto, SalonPublicDto } from '#shared/types'

definePageMeta({ layout: 'panel', middleware: 'staff', roles: ['admin'] })
useSeoMeta({ title: 'Ajustes del salón', robots: 'noindex' })

const [{ data, error, refresh }] = await Promise.all([
  useFetch<SalonPublicDto>('/api/admin/settings', { key: 'admin-settings' }),
  useFetch<{ items: ClosureDto[] }>('/api/admin/closures', { key: 'admin-closures' }),
])
const { refresh: refreshSalon } = useSalon()

async function onSaved() {
  await Promise.all([refresh(), refreshSalon()])
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div>
      <h1 class="page-title">
        Ajustes del salón
      </h1>
      <p class="text-description">
        Horario, zona horaria, duración de citas y cierres. Los cambios nunca mueven ni cancelan citas existentes.
      </p>
    </div>
    <div v-if="error" class="alert alert-error alert-soft" role="alert">
      {{ errorMessage(error, 'No se pudieron cargar los ajustes.') }}
    </div>
    <template v-else-if="data">
      <SettingsSalonSettingsForm :key="JSON.stringify(data)" :initial="data" @saved="onSaved" />
      <SettingsClosuresManager :timezone="data.timezone" />
    </template>
  </div>
</template>
