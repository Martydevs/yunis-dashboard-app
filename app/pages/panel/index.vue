<script setup lang="ts">
import { navForRole } from '#shared/navigation'

definePageMeta({ layout: 'panel', middleware: 'staff', roles: ['admin', 'accountant'] })
useSeoMeta({ title: 'Panel', robots: 'noindex' })

const { user } = useCurrentUser()
const shortcuts = computed(() => navForRole(user.value?.role).filter(i => i.to !== '/panel'))
</script>

<template>
  <div class="flex flex-col gap-6">
    <div>
      <h1 class="page-title">
        Hola{{ user?.name ? `, ${user.name}` : '' }}
      </h1>
      <p class="text-description">
        ¿Qué quieres gestionar hoy?
      </p>
    </div>
    <ul class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <li v-for="item in shortcuts" :key="item.to">
        <NuxtLink :to="item.to" class="surface-panel flex items-center gap-4 p-5 transition hover:border-primary">
          <span class="grid size-11 place-items-center rounded-full bg-secondary text-secondary-content" aria-hidden="true">
            <Icon :name="item.icon" class="size-5" />
          </span>
          <span class="font-semibold">{{ item.label }}</span>
          <Icon name="lucide:chevron-right" class="ml-auto size-5 text-muted-content" aria-hidden="true" />
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
