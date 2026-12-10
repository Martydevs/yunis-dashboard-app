import type { Role } from './roles'

export interface NavItem {
  to: string
  label: string
  icon: string
  roles: readonly Role[]
}

/** Staff panel destinations. Navigation only mirrors server rules; the server enforces them. */
export const PANEL_NAV: readonly NavItem[] = [
  { to: '/panel', label: 'Inicio', icon: 'lucide:layout-dashboard', roles: ['admin', 'accountant'] },
  { to: '/panel/citas', label: 'Citas', icon: 'lucide:calendar-days', roles: ['admin'] },
  { to: '/panel/ventas', label: 'Ventas', icon: 'lucide:receipt', roles: ['admin', 'accountant'] },
  { to: '/panel/disenos', label: 'Diseños', icon: 'lucide:images', roles: ['admin'] },
  { to: '/panel/usuarios', label: 'Usuarios', icon: 'lucide:users', roles: ['admin'] },
  { to: '/panel/ajustes', label: 'Ajustes del salón', icon: 'lucide:settings', roles: ['admin'] },
]

export function navForRole(role: Role | undefined): NavItem[] {
  return role ? PANEL_NAV.filter(item => item.roles.includes(role)) : []
}
