<script setup lang="ts">
import { PanelLeftClose, PanelLeftOpen, X } from '@lucide/vue'
import type { NavItem } from '#shared/navigation'

const props = defineProps<{
  items: readonly NavItem[]
  compact: boolean
}>()

const emit = defineEmits<{
  toggleCompact: []
  closeMobile: []
}>()
</script>

<template>
  <aside
    id="panel-nav"
    class="flex h-dvh flex-col border-r border-base-300 bg-base-200 transition-[width] duration-200 ease-out"
    :class="props.compact ? 'w-72 lg:w-20' : 'w-72 lg:w-64'"
  >
    <div
      class="flex h-16 shrink-0 items-center border-b border-base-300 px-3"
      :class="props.compact ? 'justify-between lg:justify-center lg:px-2' : 'justify-between'"
    >
      <AppBrandLogo
        to="/panel"
        :class="props.compact ? 'lg:hidden' : ''"
      />
      <button
        type="button"
        class="btn btn-ghost btn-square btn-sm text-base-content lg:hidden"
        aria-label="Cerrar navegación"
        @click="emit('closeMobile')"
      >
        <X class="size-5" aria-hidden="true" />
      </button>
      <button
        type="button"
        class="btn btn-ghost btn-square btn-sm hidden text-base-content lg:inline-flex"
        :class="props.compact ? 'tooltip tooltip-right' : ''"
        :data-tip="props.compact ? 'Expandir barra lateral' : undefined"
        :aria-label="props.compact ? 'Expandir barra lateral' : 'Contraer barra lateral'"
        :aria-expanded="!props.compact"
        @click="emit('toggleCompact')"
      >
        <PanelLeftOpen v-if="props.compact" class="size-5" aria-hidden="true" />
        <PanelLeftClose v-else class="size-5" aria-hidden="true" />
      </button>
    </div>

    <nav aria-label="Panel" class="flex-1 px-2.5 py-3">
      <ul class="menu menu-md w-full gap-1 p-0">
        <li v-for="item in props.items" :key="item.to">
          <NuxtLink
            :to="item.to"
            exact-active-class="menu-active"
            class="flex min-h-10 items-center gap-3 rounded-field transition-colors"
            :class="props.compact ? 'lg:tooltip lg:tooltip-right lg:justify-center lg:gap-0 lg:px-0' : ''"
            :data-tip="props.compact ? item.label : undefined"
          >
            <component :is="NAV_ICONS[item.icon]" class="size-5 shrink-0" aria-hidden="true" />
            <span class="truncate" :class="props.compact ? 'lg:sr-only' : ''">{{ item.label }}</span>
          </NuxtLink>
        </li>
      </ul>
    </nav>

    <div class="shrink-0 border-t border-base-300 p-2.5">
      <PanelAccountMenu :compact="props.compact" />
    </div>
  </aside>
</template>
