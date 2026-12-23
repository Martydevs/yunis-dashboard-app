<script setup lang="ts">
import { Menu } from '@lucide/vue'
import { navForRole } from '#shared/navigation'

const { user } = useCurrentUser()
const { compact, toggleCompact } = usePanelSidebar()
const items = computed(() => navForRole(user.value?.role))
const drawerOpen = ref(false)
const route = useRoute()
watch(() => route.fullPath, () => { drawerOpen.value = false })
</script>

<template>
  <div class="drawer lg:drawer-open">
    <input id="panel-drawer" v-model="drawerOpen" type="checkbox" class="drawer-toggle" aria-hidden="true" tabindex="-1">
    <div class="drawer-content flex min-h-dvh min-w-0 flex-col">
      <a href="#contenido" class="skip-link">Saltar al contenido</a>
      <header class="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-base-300 bg-base-100/90 px-4 backdrop-blur">
        <button
          type="button"
          class="btn btn-ghost btn-circle lg:hidden"
          :aria-expanded="drawerOpen"
          aria-controls="panel-nav"
          aria-label="Abrir navegación del panel"
          @click="drawerOpen = true"
        >
          <Menu class="size-5" aria-hidden="true" />
        </button>
        <AppBrandLogo to="/panel" :class="compact ? '' : 'lg:hidden'" />
        <div class="ml-auto flex items-center gap-1">
          <AppThemeToggle />
        </div>
      </header>
      <main id="contenido" class="w-full flex-1 p-4 sm:p-6" tabindex="-1">
        <slot />
      </main>
    </div>
    <div class="drawer-side z-40 overflow-x-hidden lg:overflow-visible">
      <button
        type="button"
        class="drawer-overlay lg:hidden"
        aria-label="Cerrar navegación"
        :tabindex="drawerOpen ? 0 : -1"
        @click="drawerOpen = false"
      />
      <PanelSidebar
        :items="items"
        :compact="compact"
        @toggle-compact="toggleCompact"
        @close-mobile="drawerOpen = false"
      />
    </div>
  </div>
</template>
