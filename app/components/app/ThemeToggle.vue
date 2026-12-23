<script setup lang="ts">
import { Moon, Sun } from '@lucide/vue'

const { isDark, toggle } = useTheme()
const label = computed(() => (isDark.value ? 'Usar tema claro' : 'Usar tema oscuro'))
</script>

<template>
  <button
    type="button"
    class="btn btn-ghost btn-circle"
    :aria-label="label"
    :aria-pressed="isDark"
    :title="label"
    @click="toggle"
  >
    <Sun v-if="isDark" class="size-5" aria-hidden="true" />
    <Moon v-else class="size-5" aria-hidden="true" />
  </button>
</template>
