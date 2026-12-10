export function useSignOut() {
  const pending = ref(false)
  const { refresh } = useCurrentUser()

  async function signOut() {
    pending.value = true
    try {
      await $fetch('/api/auth/sign-out', { method: 'POST', body: {} })
    }
    finally {
      await refresh()
      pending.value = false
      await navigateTo('/', { replace: true })
    }
  }
  return { signOut, pending: readonly(pending) }
}
