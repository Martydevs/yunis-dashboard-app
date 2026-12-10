/** DTOs shared by server responses and app consumers. */

export type AppointmentStatus = 'pending' | 'confirmed' | 'cancelled'

export interface AppointmentDto {
  id: string
  clientId: string | null
  clientName: string
  clientEmail: string | null
  notes: string
  designId: string | null
  designTitle: string | null
  startsAt: string
  endsAt: string
  status: AppointmentStatus
  createdAt: string
  confirmedAt: string | null
  cancelledAt: string | null
}

export interface BusinessHoursDto {
  weekday: number
  opensMin: number
  closesMin: number
}

export interface SalonPublicDto {
  name: string
  timezone: string
  currency: string
  appointmentMinutes: number
  bookingHorizonDays: number
  hours: BusinessHoursDto[]
}

export interface AvailabilityDto {
  timezone: string
  appointmentMinutes: number
  days: { date: string, slots: { start: string, end: string }[] }[]
}

export interface ClosureDto {
  id: string
  startsAt: string
  endsAt: string
  reason: string
}

export interface SaleDto {
  id: string
  saleDate: string
  description: string
  amountMinor: number
  currency: string
  clientName: string | null
  status: 'active' | 'void'
  voidReason: string | null
  createdAt: string
  createdByEmail: string | null
  updatedAt: string
  voidedAt: string | null
}

export interface SaleAuditDto {
  id: number
  action: 'create' | 'update' | 'void'
  actorEmail: string
  before: Record<string, unknown> | null
  after: Record<string, unknown>
  createdAt: string
}

export interface DesignDto {
  id: string
  title: string
  description: string
  imageAlt: string
  imageUrl: string
  published: boolean
  publishedAt: string | null
  updatedAt: string
}

export interface Paged<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}
