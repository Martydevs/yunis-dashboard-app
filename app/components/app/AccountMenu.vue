<script setup lang="ts">
import { CalendarCheck, CircleUserRound, LayoutDashboard, LogIn, LogOut } from '@lucide/vue'
import { ROLE_LABELS } from '#shared/roles'

const { user, isStaff } = useCurrentUser()
const { signOut, pending } = useSignOut()
</script>

<template>
  <NuxtLink v-if="!user" to="/entrar" class="btn btn-primary btn-sm">
    <LogIn aria-hidden="true" />
    Entrar
  </NuxtLink>
  <details v-else class="dropdown dropdown-end">
    <summary class="btn btn-ghost btn-sm gap-2">
      <CircleUserRound class="size-5" aria-hidden="true" />
      <span class="sr-only">Cuenta: </span>
      <span class="sr-only sm:not-sr-only sm:max-w-40 sm:truncate">{{ user.name || user.email }}</span>
    </summary>
    <ul class="menu dropdown-content z-50 mt-2 w-60 rounded-box border border-base-300 bg-base-100 p-2 shadow-lg">
      <li class="menu-title">
        <span class="truncate">{{ user.email }}</span>
        <span class="text-xs font-normal">{{ ROLE_LABELS[user.role] }}</span>
      </li>
      <li v-if="isStaff">
        <NuxtLink to="/panel"><LayoutDashboard aria-hidden="true" />Panel</NuxtLink>
      </li>
      <li>
        <NuxtLink to="/mis-citas"><CalendarCheck aria-hidden="true" />Mis citas</NuxtLink>
      </li>
      <li>
        <button type="button" :disabled="pending" @click="signOut">
          <LogOut aria-hidden="true" />
          {{ pending ? 'Cerrando sesión…' : 'Cerrar sesión' }}
        </button>
      </li>
    </ul>
  </details>
</template>
