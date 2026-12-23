<script setup lang="ts">
import { CircleAlert, MailCheck } from '@lucide/vue'

const emit = defineEmits<{ signedIn: [] }>()

type Step = 'email' | 'code'

const step = ref<Step>('email')
const email = ref('')
const name = ref('')
const code = ref('')
const pending = ref(false)
const error = ref<string | null>(null)
const notice = ref<string | null>(null)
const codeInput = useTemplateRef<HTMLInputElement>('codeInput')
const emailInput = useTemplateRef<HTMLInputElement>('emailInput')

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

function describe(err: { status?: number, code?: string, message?: string } | null | undefined, fallback: string) {
  if (!err) return fallback
  if (err.status === 429) return err.message && /[áéíóúñ]|demasiad/i.test(err.message) ? err.message : 'Demasiados intentos. Espera unos minutos e intenta de nuevo.'
  switch (err.code) {
    case 'INVALID_OTP': return 'El código no es válido. Revisa e intenta de nuevo.'
    case 'OTP_EXPIRED': return 'El código venció. Solicita uno nuevo.'
    case 'TOO_MANY_ATTEMPTS': return 'Superaste los intentos permitidos para este código. Solicita uno nuevo.'
  }
  return err.message && /[áéíóúñ¿¡]/i.test(err.message) ? err.message : fallback
}

async function requestCode() {
  error.value = null
  notice.value = null
  if (!EMAIL_RE.test(email.value.trim())) {
    error.value = 'Escribe un correo válido.'
    emailInput.value?.focus()
    return
  }
  pending.value = true
  try {
    const { error: err } = await authClient.emailOtp.sendVerificationOtp({ email: email.value.trim(), type: 'sign-in' })
    if (err) {
      error.value = describe(err, 'No pudimos enviar el código. Intenta de nuevo.')
      return
    }
    step.value = 'code'
    code.value = ''
    notice.value = `Te enviamos un código a ${email.value.trim()}. Vence en unos minutos y solo sirve una vez.`
    await nextTick()
    codeInput.value?.focus()
  }
  catch {
    error.value = 'No hay conexión con el servidor. Intenta de nuevo.'
  }
  finally {
    pending.value = false
  }
}

async function verifyCode() {
  error.value = null
  if (!/^\d{6}$/.test(code.value.trim())) {
    error.value = 'El código tiene 6 dígitos.'
    codeInput.value?.focus()
    return
  }
  pending.value = true
  try {
    const { error: err } = await authClient.signIn.emailOtp({
      email: email.value.trim(),
      otp: code.value.trim(),
      name: name.value.trim() || undefined,
    })
    if (err) {
      error.value = describe(err, 'No pudimos verificar el código.')
      codeInput.value?.focus()
      return
    }
    emit('signedIn')
  }
  catch {
    error.value = 'No hay conexión con el servidor. Intenta de nuevo.'
  }
  finally {
    pending.value = false
  }
}

function changeEmail() {
  step.value = 'email'
  error.value = null
  notice.value = null
  nextTick(() => emailInput.value?.focus())
}
</script>

<template>
  <div class="surface-panel p-6">
    <p v-if="notice" class="alert alert-info alert-soft mb-4" role="status">
      <MailCheck aria-hidden="true" />{{ notice }}
    </p>
    <p v-if="error" id="otp-error" class="alert alert-error alert-soft mb-4" role="alert">
      <CircleAlert aria-hidden="true" />{{ error }}
    </p>

    <form v-if="step === 'email'" class="flex flex-col gap-4" novalidate @submit.prevent="requestCode">
      <label class="floating-label">
        <span>Correo electrónico</span>
        <input
          ref="emailInput"
          v-model="email"
          type="email"
          name="email"
          autocomplete="email"
          inputmode="email"
          required
          class="input input-lg w-full"
          placeholder="Correo electrónico"
          :aria-invalid="!!error"
          :aria-describedby="error ? 'otp-error' : undefined"
        >
      </label>
      <label class="floating-label">
        <span>Tu nombre (opcional)</span>
        <input v-model="name" type="text" name="name" autocomplete="name" maxlength="120" class="input input-lg w-full" placeholder="Tu nombre (opcional)">
      </label>
      <button type="submit" class="btn btn-primary btn-lg" :disabled="pending">
        <span v-if="pending" class="loading loading-spinner" aria-hidden="true" />
        {{ pending ? 'Enviando código…' : 'Enviar código' }}
      </button>
    </form>

    <form v-else class="flex flex-col gap-4" novalidate @submit.prevent="verifyCode">
      <label class="floating-label">
        <span>Código de 6 dígitos</span>
        <input
          ref="codeInput"
          v-model="code"
          type="text"
          name="otp"
          inputmode="numeric"
          autocomplete="one-time-code"
          pattern="[0-9]{6}"
          maxlength="6"
          required
          class="input input-lg w-full text-center text-2xl tracking-[0.5em]"
          placeholder="Código de 6 dígitos"
          :aria-invalid="!!error"
          :aria-describedby="error ? 'otp-error' : undefined"
        >
      </label>
      <button type="submit" class="btn btn-primary btn-lg" :disabled="pending">
        <span v-if="pending" class="loading loading-spinner" aria-hidden="true" />
        {{ pending ? 'Verificando…' : 'Entrar' }}
      </button>
      <div class="flex flex-wrap justify-between gap-2">
        <button type="button" class="btn btn-ghost btn-sm" :disabled="pending" @click="changeEmail">
          Cambiar correo
        </button>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="pending" @click="requestCode">
          Reenviar código
        </button>
      </div>
    </form>
  </div>
</template>
