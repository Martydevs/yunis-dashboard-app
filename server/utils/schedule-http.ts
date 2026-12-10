import { ScheduleError } from '../lib/appointments'
import { fail } from './http'

/** Converts domain scheduling errors into HTTP errors with Spanish explanations. */
export function rethrowSchedule(error: unknown): never {
  if (error instanceof ScheduleError) fail(error.status, error.message, { code: error.code })
  throw error
}
