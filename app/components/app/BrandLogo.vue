<script setup lang="ts">
import { Sparkles } from '@lucide/vue'

withDefaults(defineProps<{ to?: string }>(), { to: '/' })
</script>

<template>
  <NuxtLink :to="to" class="inline-flex items-center gap-2 rounded-field font-bold tracking-tight">
    <span class="grid size-9 place-items-center rounded-full bg-primary text-primary-content" aria-hidden="true">
      <Sparkles class="size-5" aria-hidden="true" />
    </span>
    <span class="text-lg">Yunis <span class="text-primary">Nails</span></span>
  </NuxtLink>
</template>
