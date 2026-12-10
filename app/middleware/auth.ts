/** Requires any signed-in user; otherwise redirects to sign-in and returns afterwards. */
export default defineNuxtRouteMiddleware(async (to) => {
  const { user, ensureLoaded } = useCurrentUser()
  await ensureLoaded()
  if (!user.value) return navigateTo({ path: '/entrar', query: { redirect: to.fullPath } })
})
