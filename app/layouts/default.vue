<script setup lang="ts">
import { CalendarCheck, CalendarPlus, Images, Menu, X } from '@lucide/vue'

const links = [
  { to: '/catalogo', label: 'Catálogo', icon: Images },
  { to: '/reservar', label: 'Reservar cita', icon: CalendarPlus },
  { to: '/mis-citas', label: 'Mis citas', icon: CalendarCheck },
]
const menuOpen = ref(false)
const route = useRoute()
watch(() => route.fullPath, () => { menuOpen.value = false })
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <a href="#contenido" class="skip-link">Saltar al contenido</a>
    <header class="sticky top-0 z-40 border-b border-base-300 bg-base-100/90 backdrop-blur">
      <div class="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4">
        <AppBrandLogo />
        <nav aria-label="Principal" class="ml-6 hidden md:block">
          <ul class="flex items-center gap-1">
            <li v-for="link in links" :key="link.to">
              <NuxtLink :to="link.to" class="btn btn-ghost btn-sm" active-class="btn-active">
                {{ link.label }}
              </NuxtLink>
            </li>
          </ul>
        </nav>
        <div class="ml-auto flex items-center gap-1">
          <AppThemeToggle />
          <AppAccountMenu />
          <button
            type="button"
            class="btn btn-ghost btn-circle md:hidden"
            :aria-expanded="menuOpen"
            aria-controls="menu-movil"
            :aria-label="menuOpen ? 'Cerrar menú' : 'Abrir menú'"
            @click="menuOpen = !menuOpen"
          >
            <X v-if="menuOpen" class="size-5" aria-hidden="true" />
            <Menu v-else class="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>
      <nav v-show="menuOpen" id="menu-movil" aria-label="Principal (móvil)" class="border-t border-base-300 md:hidden">
        <ul class="menu w-full gap-1 p-3">
          <li v-for="link in links" :key="link.to">
            <NuxtLink :to="link.to" active-class="menu-active">
              <component :is="link.icon" aria-hidden="true" />{{ link.label }}
            </NuxtLink>
          </li>
        </ul>
      </nav>
    </header>
    <main id="contenido" class="mx-auto w-full max-w-6xl flex-1 px-4 py-8" tabindex="-1">
      <slot />
    </main>
    <footer class="border-t border-base-300 py-6 text-center text-description">
      © {{ new Date().getFullYear() }} Yunis Nails
    </footer>
  </div>
</template>
