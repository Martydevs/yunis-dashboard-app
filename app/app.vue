<script setup lang="ts">
const { theme } = useTheme()
const { ensureLoaded } = useCurrentUser()

useHead({
  htmlAttrs: { 'data-theme': theme },
  titleTemplate: t => (t && t !== 'Yunis Nails' ? `${t} · Yunis Nails` : 'Yunis Nails'),
})

await ensureLoaded()
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <NuxtRouteAnnouncer />
</template>
