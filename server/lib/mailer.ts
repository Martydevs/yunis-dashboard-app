import { Resend } from 'resend'
import { getEnv } from '../utils/env'

let client: Resend | undefined

export class EmailDeliveryError extends Error {
  constructor(cause: string) {
    super(`No se pudo enviar el correo: ${cause}`)
    this.name = 'EmailDeliveryError'
  }
}

export async function sendOtpEmail(to: string, otp: string, minutes: number): Promise<void> {
  const { NUXT_RESEND_API_KEY: RESEND_API_KEY, NUXT_EMAIL_FROM: EMAIL_FROM } = getEnv('email')
  client ??= new Resend(RESEND_API_KEY)
  const text = `Tu código para entrar a Yunis Nails es ${otp}. Vence en ${minutes} minutos y solo puede usarse una vez. Si no lo solicitaste, ignora este correo.`
  const html = `<div style="font-family:Montserrat,Arial,sans-serif;font-size:15px;color:#1f1f23">
  <p>Tu código para entrar a <strong>Yunis Nails</strong> es:</p>
  <p style="font-size:28px;letter-spacing:6px;font-weight:700;color:#db2777">${otp}</p>
  <p>Vence en ${minutes} minutos y solo puede usarse una vez.</p>
  <p style="color:#6b7280">Si no lo solicitaste, ignora este correo.</p></div>`
  const { error } = await client.emails.send({ from: EMAIL_FROM, to, subject: `Tu código de acceso: ${otp}`, text, html })
  if (error) throw new EmailDeliveryError(error.message)
}
