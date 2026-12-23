<script setup lang="ts">
import { Search } from '@lucide/vue'
import { ROLE_LABELS, ROLES, type Role } from '#shared/roles'

definePageMeta({ layout: 'panel', middleware: 'staff', roles: ['admin'] })
useSeoMeta({ title: 'Usuarios', robots: 'noindex' })

interface UserRow { id: string, email: string, name: string, role: Role, emailVerified: boolean }
interface UserPage { items: UserRow[], total: number, page: number, pageSize: number }

const search = ref('')
const appliedSearch = ref('')
const page = ref(1)
const { data, status, error, refresh } = await useFetch<UserPage>('/api/admin/users', {
  query: { q: appliedSearch, page },
})
const totalPages = computed(() => (data.value ? Math.max(1, Math.ceil(data.value.total / data.value.pageSize)) : 1))

const { user: me, refresh: refreshMe } = useCurrentUser()
const savingId = ref<string | null>(null)
const message = ref<{ kind: 'success' | 'error', text: string } | null>(null)

function applySearch() {
  page.value = 1
  appliedSearch.value = search.value.trim()
}

async function changeRole(row: UserRow, role: Role) {
  if (role === row.role) return
  savingId.value = row.id
  message.value = null
  try {
    await $fetch(`/api/admin/users/${encodeURIComponent(row.id)}/role`, { method: 'PATCH', body: { role } })
    message.value = { kind: 'success', text: `${row.email} ahora es ${ROLE_LABELS[role].toLowerCase()}.` }
    if (row.id === me.value?.id) await refreshMe()
  }
  catch (err) {
    message.value = { kind: 'error', text: errorMessage(err, 'No se pudo cambiar el rol.') }
  }
  finally {
    savingId.value = null
    await refresh()
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div>
      <h1 class="page-title">
        Usuarios y roles
      </h1>
      <p class="text-description">
        Las cuentas nuevas son clientes. Solo administradores pueden asignar roles; siempre debe quedar al menos un administrador.
      </p>
    </div>

    <form role="search" class="flex flex-wrap gap-2" @submit.prevent="applySearch">
      <label class="input w-full max-w-sm">
        <Search aria-hidden="true" />
        <span class="sr-only">Buscar por correo o nombre</span>
        <input v-model="search" type="search" placeholder="Buscar por correo o nombre">
      </label>
      <button type="submit" class="btn">
        Buscar
      </button>
    </form>

    <p v-if="message" :class="['alert alert-soft', message.kind === 'success' ? 'alert-success' : 'alert-error']" :role="message.kind === 'error' ? 'alert' : 'status'">
      {{ message.text }}
    </p>

    <div v-if="error" class="alert alert-error alert-soft" role="alert">
      {{ errorMessage(error, 'No se pudieron cargar los usuarios.') }}
      <button type="button" class="btn btn-sm" @click="() => refresh()">
        Reintentar
      </button>
    </div>
    <div v-else-if="status === 'pending' && !data" class="flex items-center gap-2" role="status">
      <span class="loading loading-spinner" aria-hidden="true" />Cargando usuarios…
    </div>
    <p v-else-if="data && data.items.length === 0" class="surface-muted p-6 text-center text-description">
      No hay usuarios que coincidan.
    </p>
    <div v-else-if="data" class="surface-panel overflow-x-auto">
      <table class="table">
        <caption class="sr-only">
          Usuarios registrados y su rol
        </caption>
        <thead>
          <tr>
            <th scope="col">
              Correo
            </th>
            <th scope="col" class="hidden sm:table-cell">
              Nombre
            </th>
            <th scope="col">
              Rol
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in data.items" :key="row.id">
            <td class="max-w-56 truncate">
              {{ row.email }}
              <span v-if="!row.emailVerified" class="badge badge-ghost badge-sm ml-1">sin verificar</span>
            </td>
            <td class="hidden sm:table-cell">
              {{ row.name }}
            </td>
            <td>
              <label class="sr-only" :for="`role-${row.id}`">Rol de {{ row.email }}</label>
              <select
                :id="`role-${row.id}`"
                class="select select-sm w-40"
                :value="row.role"
                :disabled="savingId === row.id"
                @change="changeRole(row, ($event.target as HTMLSelectElement).value as Role)"
              >
                <option v-for="r in ROLES" :key="r" :value="r">
                  {{ ROLE_LABELS[r] }}
                </option>
              </select>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <nav v-if="data && totalPages > 1" class="join self-center" aria-label="Paginación de usuarios">
      <button type="button" class="join-item btn" :disabled="page <= 1" @click="page--">
        Anterior
      </button>
      <span class="join-item btn btn-disabled" aria-current="page">Página {{ page }} de {{ totalPages }}</span>
      <button type="button" class="join-item btn" :disabled="page >= totalPages" @click="page++">
        Siguiente
      </button>
    </nav>
  </div>
</template>
