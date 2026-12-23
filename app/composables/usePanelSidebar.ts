const COOKIE = 'yunis-sidebar-compact'

/**
 * Desktop sidebar compact/expanded preference persisted in a cookie
 * so SSR renders the chosen width without layout shift.
 */
export function usePanelSidebar() {
  const cookie = useCookie<boolean>(COOKIE, {
    default: () => false,
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
    path: '/',
  })

  const compact = computed(() => Boolean(cookie.value))

  function setCompact(next: boolean) {
    cookie.value = next
  }

  function toggleCompact() {
    setCompact(!compact.value)
  }

  return { compact, setCompact, toggleCompact }
}
