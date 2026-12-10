import { z } from 'zod'
import { confirmAppointment } from '../../../../lib/appointments'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'admin')
  const id = parseParam(event, 'id', z.uuid())
  try {
    return await confirmAppointment(id, user.id)
  }
  catch (error) {
    rethrowSchedule(error)
  }
})
