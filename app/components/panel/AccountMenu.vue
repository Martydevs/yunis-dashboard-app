<script setup lang="ts">
import { ROLE_LABELS } from '#shared/roles'

const props = withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

const { user } = useCurrentUser()
const { signOut, pending } = useSignOut()
const route = useRoute()

const open = ref(false)
const rootEl = ref<HTMLElement | null>(null)

const displayName = computed(() => user.value?.name?.trim() || user.value?.email || '')

const initials = computed(() => {
  const source = displayName.value
  if (!source) return 'U'
  const parts = source.split(/[\s@._-]+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
})

watch(() => route.fullPath, () => {
  open.value = false
})

function onDocumentClick(event: MouseEvent) {
  if (!open.value || !rootEl.value) return
  if (event.target instanceof Node && !rootEl.value.contains(event.target)) {
    open.value = false
  }
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (open.value && event.key === 'Escape') {
    open.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onDocumentKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onDocumentKeydown)
})

async function handleSignOut() {
  open.value = false
  await signOut()
}
</script>

<template>
  <div
    v-if="user"
    ref="rootEl"
    class="dropdown w-full"
    :class="[
      open ? 'dropdown-open' : '',
      props.compact ? 'dropdown-top lg:dropdown-right lg:dropdown-end' : 'dropdown-top',
    ]"
  >
    <button
      type="button"
      class="btn btn-ghost h-auto min-h-12 w-full justify-start gap-3 rounded-field px-2 py-2 text-left font-normal"
      :class="props.compact ? (open ? 'lg:justify-center lg:gap-0 lg:px-0' : 'lg:tooltip lg:tooltip-right lg:justify-center lg:gap-0 lg:px-0') : ''"
      :data-tip="props.compact && !open ? displayName : undefined"
      :aria-expanded="open"
      aria-controls="panel-account-menu"
      @click="open = !open"
    >
      <span class="avatar avatar-placeholder shrink-0" aria-hidden="true">
        <span class="grid size-9 place-items-center rounded-full bg-secondary text-xs font-bold text-secondary-content ring-1 ring-base-300">
          {{ initials }}
        </span>
      </span>
      <span class="min-w-0 flex-1" :class="props.compact ? 'lg:sr-only' : ''">
        <span class="sr-only">Cuenta: </span>
        <span class="block truncate text-sm font-semibold leading-tight text-base-content">
          {{ displayName }}
        </span>
        <span class="block truncate text-xs leading-tight text-muted-content">
          {{ ROLE_LABELS[user.role] }}
        </span>
      </span>
      <Icon
        name="lucide:chevrons-up-down"
        class="size-4 shrink-0 text-muted-content transition-transform duration-150"
        :class="[props.compact ? 'lg:hidden' : '', open ? 'rotate-180' : '']"
        aria-hidden="true"
      />
    </button>

    <ul
      v-if="open"
      id="panel-account-menu"
      class="menu dropdown-content z-50 mb-2 w-full rounded-box border border-base-300 bg-base-100 p-2 shadow-lg"
      :class="props.compact ? 'lg:mb-0 lg:ml-2 lg:w-60' : ''"
    >
      <li class="menu-title px-2 py-1.5">
        <span class="block truncate text-xs font-semibold text-base-content">{{ displayName }}</span>
        <span class="block truncate text-xs font-normal text-muted-content">{{ user.email }}</span>
      </li>
      <li>
        <NuxtLink to="/mis-citas" @click="open = false">
          <Icon name="lucide:calendar-check" class="size-4 shrink-0" aria-hidden="true" />
          Mis citas
        </NuxtLink>
      </li>
      <li>
        <NuxtLink to="/" @click="open = false">
          <Icon name="lucide:arrow-left" class="size-4 shrink-0" aria-hidden="true" />
          Ir al sitio público
        </NuxtLink>
      </li>
      <li class="pointer-events-none my-1 border-t border-base-300" aria-hidden="true" />
      <li>
        <button
          type="button"
          class="text-error"
          :disabled="pending"
          @click="handleSignOut"
        >
          <Icon name="lucide:log-out" class="size-4 shrink-0" aria-hidden="true" />
          {{ pending ? 'Cerrando sesión…' : 'Cerrar sesión' }}
        </button>
      </li>
    </ul>
  </div>
</template>
