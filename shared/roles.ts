export const ROLES = ['client', 'admin', 'accountant'] as const
export type Role = (typeof ROLES)[number]

export const STAFF_ROLES: readonly Role[] = ['admin', 'accountant']

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value)
}

export const ROLE_LABELS: Record<Role, string> = {
  client: 'Cliente',
  admin: 'Administrador',
  accountant: 'Contador',
}
