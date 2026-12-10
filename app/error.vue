<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()
const title = computed(() => {
  switch (props.error.statusCode) {
    case 401: return 'Inicia sesión para continuar'
    case 403: return 'No tienes permiso para ver esta página'
    case 404: return 'No encontramos esta página'
    default: return 'Algo salió mal'
  }
})
useSeoMeta({ title: title.value, robots: 'noindex' })
const { theme } = useTheme()
useHead({ htmlAttrs: { 'data-theme': theme } })
</script>

<template>
  <main class="grid min-h-dvh place-items-center p-6">
    <div class="flex max-w-md flex-col items-center gap-4 text-center">
      <p class="text-6xl font-extrabold text-primary">
        {{ error.statusCode }}
      </p>
      <h1 class="page-title">
        {{ title }}
      </h1>
      <p class="text-description">
        {{ error.statusCode === 403 ? 'Tu cuenta no tiene acceso a esta sección.' : 'Puedes volver al inicio y continuar desde ahí.' }}
      </p>
      <button type="button" class="btn btn-primary" @click="clearError({ redirect: '/' })">
        Volver al inicio
      </button>
    </div>
  </main>
</template>
