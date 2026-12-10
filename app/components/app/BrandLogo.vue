<script setup lang="ts">
withDefaults(defineProps<{ to?: string }>(), { to: '/' })
</script>

<template>
  <NuxtLink :to="to" class="inline-flex items-center gap-2 rounded-field font-bold tracking-tight">
    <span class="grid size-9 place-items-center rounded-full bg-primary text-primary-content" aria-hidden="true">
      <Icon name="lucide:sparkles" class="size-5" />
    </span>
    <span class="text-lg">Yunis <span class="text-primary">Nails</span></span>
  </NuxtLink>
</template>
