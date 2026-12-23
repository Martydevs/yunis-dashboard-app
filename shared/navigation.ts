import type { Role } from './roles'

export type NavIcon
  = | 'layout-dashboard'
    | 'calendar-days'
    | 'receipt'
    | 'images'
    | 'users'
    | 'settings'

export interface NavItem {
  to: string
  label: string
  icon: NavIcon
  roles: readonly Role[]
}

/** Staff panel destinations. Navigation only mirrors server rules; the server enforces them. */
export const PANEL_NAV: readonly NavItem[] = [
  { to: '/panel', label: 'Inicio', icon: 'layout-dashboard', roles: ['admin', 'accountant'] },
  { to: '/panel/citas', label: 'Citas', icon: 'calendar-days', roles: ['admin'] },
  { to: '/panel/ventas', label: 'Ventas', icon: 'receipt', roles: ['admin', 'accountant'] },
  { to: '/panel/disenos', label: 'Diseños', icon: 'images', roles: ['admin'] },
  { to: '/panel/usuarios', label: 'Usuarios', icon: 'users', roles: ['admin'] },
  { to: '/panel/ajustes', label: 'Ajustes del salón', icon: 'settings', roles: ['admin'] },
]

export function navForRole(role: Role | undefined): NavItem[] {
  return role ? PANEL_NAV.filter(item => item.roles.includes(role)) : []
}
