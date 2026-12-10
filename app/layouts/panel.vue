<script setup lang="ts">
import { navForRole } from '#shared/navigation'
import { ROLE_LABELS } from '#shared/roles'

const { user } = useCurrentUser()
const items = computed(() => navForRole(user.value?.role))
const drawerOpen = ref(false)
const route = useRoute()
watch(() => route.fullPath, () => { drawerOpen.value = false })
</script>

<template>
  <div class="drawer lg:drawer-open">
    <input id="panel-drawer" v-model="drawerOpen" type="checkbox" class="drawer-toggle" aria-hidden="true" tabindex="-1">
    <div class="drawer-content flex min-h-dvh flex-col">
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
          <Icon name="lucide:menu" class="size-5" aria-hidden="true" />
        </button>
        <AppBrandLogo to="/panel" class="lg:hidden" />
        <div class="ml-auto flex items-center gap-1">
          <AppThemeToggle />
          <AppAccountMenu />
        </div>
      </header>
      <main id="contenido" class="w-full flex-1 p-4 sm:p-6" tabindex="-1">
        <slot />
      </main>
    </div>
    <div class="drawer-side z-40">
      <button
        type="button"
        class="drawer-overlay"
        aria-label="Cerrar navegación"
        :tabindex="drawerOpen ? 0 : -1"
        @click="drawerOpen = false"
      />
      <aside id="panel-nav" class="flex min-h-full w-72 flex-col gap-4 border-r border-base-300 bg-base-200 p-4">
        <div class="flex items-center justify-between">
          <AppBrandLogo to="/panel" />
          <button type="button" class="btn btn-ghost btn-circle btn-sm lg:hidden" aria-label="Cerrar navegación" @click="drawerOpen = false">
            <Icon name="lucide:x" aria-hidden="true" />
          </button>
        </div>
        <p v-if="user" class="text-description">
          {{ ROLE_LABELS[user.role] }}
        </p>
        <nav aria-label="Panel">
          <ul class="menu w-full gap-1 p-0">
            <li v-for="item in items" :key="item.to">
              <NuxtLink :to="item.to" exact-active-class="menu-active">
                <Icon :name="item.icon" class="size-5" aria-hidden="true" />{{ item.label }}
              </NuxtLink>
            </li>
          </ul>
        </nav>
        <NuxtLink to="/" class="btn btn-ghost btn-sm mt-auto justify-start">
          <Icon name="lucide:arrow-left" aria-hidden="true" />Ir al sitio público
        </NuxtLink>
      </aside>
    </div>
  </div>
</template>
