import type { SalonPublicDto } from '#shared/types'

/** Public salon configuration (timezone, duration, currency), shared app-wide. */
export function useSalon() {
  return useFetch<SalonPublicDto>('/api/salon', { key: 'salon', dedupe: 'defer' })
}
