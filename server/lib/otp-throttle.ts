import { query, type Queryable } from '../utils/db'

export const OTP_EMAIL_WINDOW_SECONDS = 15 * 60
export const OTP_EMAIL_MAX_SENDS = 5

/**
 * Atomically counts an OTP send for `email` in a fixed window.
 * Returns false when the limit is exceeded (the send must not happen).
 */
export async function consumeOtpSend(
  email: string,
  db?: Queryable,
  windowSeconds = OTP_EMAIL_WINDOW_SECONDS,
  max = OTP_EMAIL_MAX_SENDS,
): Promise<boolean> {
  const { rows } = await query<{ sends: number }>(
    `INSERT INTO auth_email_throttle AS t (email, window_start, sends)
     VALUES ($1, now(), 1)
     ON CONFLICT (email) DO UPDATE SET
       window_start = CASE WHEN t.window_start < now() - make_interval(secs => $2) THEN now() ELSE t.window_start END,
       sends        = CASE WHEN t.window_start < now() - make_interval(secs => $2) THEN 1 ELSE t.sends + 1 END
     RETURNING sends`,
    [email.trim().toLowerCase(), windowSeconds],
    db,
  )
  return (rows[0]?.sends ?? Infinity) <= max
}
