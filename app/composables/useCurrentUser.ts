import type { Role } from '#shared/roles'

export interface SessionUser {
  id: string
  email: string
  name: string
  role: Role
}

/**
 * Current user as seen by the server (role re-read from the database each request).
 * Shared across the app through useState; refresh after sign-in/out.
 */
export function useCurrentUser() {
  const user = useState<SessionUser | null>('current-user', () => null)
  const loaded = useState<boolean>('current-user-loaded', () => false)

  async function refresh() {
    const fetcher = import.meta.server ? useRequestFetch() : $fetch
    try {
      const res = await fetcher<{ user: SessionUser | null }>('/api/me')
      user.value = res.user
    }
    catch {
      user.value = null
    }
    loaded.value = true
  }

  async function ensureLoaded() {
    if (!loaded.value) await refresh()
  }

  const isStaff = computed(() => user.value?.role === 'admin' || user.value?.role === 'accountant')

  return { user: readonly(user), loaded: readonly(loaded), isStaff, refresh, ensureLoaded }
}
