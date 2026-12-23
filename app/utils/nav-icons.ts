import type { Component } from 'vue'
import type { NavIcon } from '#shared/navigation'
import {
  CalendarDays,
  Images,
  LayoutDashboard,
  Receipt,
  Settings,
  Users,
} from '@lucide/vue'

export const NAV_ICONS: Record<NavIcon, Component> = {
  'layout-dashboard': LayoutDashboard,
  'calendar-days': CalendarDays,
  'receipt': Receipt,
  'images': Images,
  'users': Users,
  'settings': Settings,
}
