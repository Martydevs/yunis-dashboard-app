<script setup lang="ts">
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
    <Icon :name="isDark ? 'lucide:sun' : 'lucide:moon'" class="size-5" aria-hidden="true" />
  </button>
</template>
