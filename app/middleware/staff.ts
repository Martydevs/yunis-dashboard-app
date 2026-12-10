import { isRole, type Role } from '#shared/roles'

declare module '#app' {
  interface PageMeta {
    /** Roles allowed to view the page. Navigation convenience only; APIs enforce access. */
    roles?: Role[]
  }
}

export default defineNuxtRouteMiddleware(async (to) => {
  const { user, ensureLoaded } = useCurrentUser()
  await ensureLoaded()
  if (!user.value) return navigateTo({ path: '/entrar', query: { redirect: to.fullPath } })
  const allowed = (to.meta.roles ?? ['admin', 'accountant']).filter(isRole)
  if (!allowed.includes(user.value.role)) {
    throw createError({ statusCode: 403, message: 'No tienes permiso para ver esta página.', fatal: true })
  }
})
