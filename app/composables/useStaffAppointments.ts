import type { AppointmentDto } from '#shared/types'

interface Range { from: string, to: string }

function initialRange(): Range {
  const now = Date.now()
  return { from: new Date(now - 14 * 86_400_000).toISOString(), to: new Date(now + 35 * 86_400_000).toISOString() }
}

/**
 * Staff appointment data + persisted operations. The server is the source of truth: after every
 * mutation the visible range and pending list are reloaded.
 */
export function useStaffAppointments() {
  const range = ref<Range>(initialRange())
  const list = useFetch<{ items: AppointmentDto[] }>('/api/admin/appointments', {
    key: 'staff-appointments',
    query: computed(() => ({ from: range.value.from, to: range.value.to })),
  })
  const pending = useFetch<{ items: AppointmentDto[] }>('/api/admin/appointments/pending', { key: 'staff-pending' })

  const busy = ref(false)
  const feedback = ref<{ kind: 'success' | 'error', text: string } | null>(null)

  /** Widen the loaded window (max 62 days) around the calendar's visible range. */
  function showRange(visible: Range) {
    const from = new Date(new Date(visible.from).getTime() - 7 * 86_400_000).toISOString()
    const to = new Date(Math.min(new Date(visible.to).getTime() + 7 * 86_400_000, new Date(from).getTime() + 62 * 86_400_000)).toISOString()
    if (from < range.value.from || to > range.value.to) range.value = { from, to }
  }

  async function reload() {
    await Promise.all([list.refresh(), pending.refresh()])
  }

  async function run<T>(action: () => Promise<T>, success: string, failure: string): Promise<T | null> {
    busy.value = true
    feedback.value = null
    try {
      const result = await action()
      feedback.value = { kind: 'success', text: success }
      return result
    }
    catch (error) {
      feedback.value = { kind: 'error', text: errorMessage(error, failure) }
      return null
    }
    finally {
      busy.value = false
      await reload()
    }
  }

  const confirm = (id: string) => run(
    () => $fetch<AppointmentDto>(`/api/admin/appointments/${id}/confirm`, { method: 'POST' }),
    'Cita confirmada.',
    'No se pudo confirmar la cita.',
  )
  const cancel = (id: string) => run(
    () => $fetch<AppointmentDto>(`/api/admin/appointments/${id}/cancel`, { method: 'POST' }),
    'Cita cancelada. Queda en el historial.',
    'No se pudo cancelar la cita.',
  )
  const update = (id: string, body: { startsAt?: string, endsAt?: string, clientName?: string, notes?: string }) => run(
    () => $fetch<AppointmentDto>(`/api/admin/appointments/${id}`, { method: 'PATCH', body }),
    body.startsAt ? 'Cita reprogramada.' : 'Cita actualizada.',
    'No se pudo guardar la cita.',
  )
  const create = (body: { clientName: string, clientEmail?: string, startsAt: string, endsAt: string, notes: string }) => run(
    () => $fetch<AppointmentDto>('/api/admin/appointments', { method: 'POST', body }),
    'Cita confirmada creada.',
    'No se pudo crear la cita.',
  )

  return { list, pending, range: readonly(range), showRange, reload, busy: readonly(busy), feedback, confirm, cancel, update, create }
}
