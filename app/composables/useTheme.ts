export type ThemeName = 'yunis' | 'yunis-dark'

const COOKIE = 'yunis-theme'

/**
 * Theme persisted in a cookie so the server renders the chosen theme (no flash on reload).
 */
export function useTheme() {
  const cookie = useCookie<ThemeName>(COOKIE, {
    default: () => 'yunis',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
    path: '/',
  })
  const theme = computed<ThemeName>(() => (cookie.value === 'yunis-dark' ? 'yunis-dark' : 'yunis'))
  const isDark = computed(() => theme.value === 'yunis-dark')

  function setTheme(next: ThemeName) {
    cookie.value = next
  }
  function toggle() {
    setTheme(isDark.value ? 'yunis' : 'yunis-dark')
  }
  return { theme, isDark, setTheme, toggle }
}
