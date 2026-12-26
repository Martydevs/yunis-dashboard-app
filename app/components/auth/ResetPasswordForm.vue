<script setup lang="ts">
import { CircleAlert, Eye, EyeOff, MailCheck } from '@lucide/vue'

const props = defineProps<{
  initialEmail?: string
}>()

const emit = defineEmits<{
  resetComplete: [email: string]
}>()

type Step = 'email' | 'code'
type ErrorField = 'email' | 'code' | 'password' | 'confirmPassword' | 'form' | null

interface AuthErrorLike {
  status?: number
  code?: string
  message?: string
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const OTP_RE = /^\d{6}$/
const PASSWORD_MIN_LENGTH = 8
const PASSWORD_MAX_LENGTH = 128
const NEUTRAL_CODE_NOTICE = 'Si existe una cuenta con ese correo, te enviamos un código de 6 dígitos. Vence en unos minutos y solo sirve una vez.'

const step = shallowRef<Step>('email')
const email = shallowRef(props.initialEmail?.trim() ?? '')
const code = shallowRef('')
const password = shallowRef('')
const confirmPassword = shallowRef('')
const showPasswords = shallowRef(false)
const pending = shallowRef(false)
const error = shallowRef<string | null>(null)
const errorField = shallowRef<ErrorField>(null)
const notice = shallowRef<string | null>(null)

const emailInput = useTemplateRef<HTMLInputElement>('emailInput')
const codeInput = useTemplateRef<HTMLInputElement>('codeInput')
const passwordInput = useTemplateRef<HTMLInputElement>('passwordInput')
const confirmPasswordInput = useTemplateRef<HTMLInputElement>('confirmPasswordInput')

const errorId = useId()
const passwordHintId = useId()

const passwordInputType = computed(() => (showPasswords.value ? 'text' : 'password'))
const togglePasswordsLabel = computed(() => (showPasswords.value ? 'Ocultar contraseñas' : 'Mostrar contraseñas'))
const emailInvalid = computed(() => errorField.value === 'email' || errorField.value === 'form')
const codeInvalid = computed(() => errorField.value === 'code' || errorField.value === 'form')
const passwordInvalid = computed(() => errorField.value === 'password' || errorField.value === 'form')
const confirmPasswordInvalid = computed(() => errorField.value === 'confirmPassword' || errorField.value === 'form')
const passwordDescribedBy = computed(() => (error.value ? `${passwordHintId} ${errorId}` : passwordHintId))

watch(() => props.initialEmail, (value) => {
  if (step.value === 'email' && typeof value === 'string') {
    email.value = value.trim()
  }
})

function clearSensitiveInputs() {
  code.value = ''
  password.value = ''
  confirmPassword.value = ''
  showPasswords.value = false
}

function rateLimitMessage(err: AuthErrorLike) {
  return err.message && /[áéíóúñ]|demasiad/i.test(err.message)
    ? err.message
    : 'Demasiados intentos. Espera unos minutos e intenta de nuevo.'
}

function describeSendError(err: AuthErrorLike | null | undefined) {
  if (!err) return 'No pudimos enviar el código. Intenta de nuevo.'
  if (err.status === 429) return rateLimitMessage(err)
  return err.message && /[áéíóúñ¿¡]/i.test(err.message)
    ? err.message
    : 'No pudimos enviar el código. Intenta de nuevo.'
}

function describeResetError(err: AuthErrorLike | null | undefined): { message: string, field: ErrorField } {
  if (!err) return { message: 'No pudimos restablecer tu contraseña. Intenta de nuevo.', field: 'form' }
  if (err.status === 429) return { message: rateLimitMessage(err), field: 'form' }
  switch (err.code) {
    case 'INVALID_OTP':
    case 'USER_NOT_FOUND':
      return { message: 'El código no es válido. Revisa e intenta de nuevo.', field: 'code' }
    case 'OTP_EXPIRED':
      return { message: 'El código venció. Solicita uno nuevo.', field: 'code' }
    case 'TOO_MANY_ATTEMPTS':
      return { message: 'Superaste los intentos permitidos para este código. Solicita uno nuevo.', field: 'code' }
    case 'PASSWORD_TOO_SHORT':
      return { message: `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`, field: 'password' }
    case 'PASSWORD_TOO_LONG':
      return { message: `La contraseña no puede superar ${PASSWORD_MAX_LENGTH} caracteres.`, field: 'password' }
  }
  const message = err.message && /[áéíóúñ¿¡]/i.test(err.message)
    ? err.message
    : 'No pudimos restablecer tu contraseña. Verifica el código e intenta de nuevo.'
  return { message, field: 'form' }
}

async function advanceToCodeStep() {
  step.value = 'code'
  clearSensitiveInputs()
  notice.value = NEUTRAL_CODE_NOTICE
  await nextTick()
  codeInput.value?.focus()
}

async function requestCode() {
  if (pending.value) return
  error.value = null
  errorField.value = null
  notice.value = null

  const normalizedEmail = email.value.trim().toLowerCase()
  if (!EMAIL_RE.test(normalizedEmail) || normalizedEmail.length > 254) {
    error.value = 'Escribe un correo válido.'
    errorField.value = 'email'
    emailInput.value?.focus()
    return
  }

  pending.value = true
  try {
    const { error: err } = await authClient.emailOtp.sendVerificationOtp({
      email: normalizedEmail,
      type: 'forget-password',
    })
    if (err) {
      if (err.code === 'USER_NOT_FOUND') {
        await advanceToCodeStep()
        return
      }
      error.value = describeSendError(err)
      errorField.value = err.status === 429 ? 'form' : 'email'
      return
    }
    await advanceToCodeStep()
  }
  catch {
    error.value = 'No hay conexión con el servidor. Intenta de nuevo.'
    errorField.value = 'form'
  }
  finally {
    pending.value = false
  }
}

async function resetPassword() {
  if (pending.value) return
  error.value = null
  errorField.value = null

  const normalizedEmail = email.value.trim().toLowerCase()
  const trimmedCode = code.value.trim()
  if (!OTP_RE.test(trimmedCode)) {
    error.value = 'El código tiene 6 dígitos.'
    errorField.value = 'code'
    codeInput.value?.focus()
    return
  }

  if (!password.value) {
    error.value = 'Escribe una nueva contraseña.'
    errorField.value = 'password'
    passwordInput.value?.focus()
    return
  }
  if (password.value.length < PASSWORD_MIN_LENGTH) {
    error.value = `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`
    errorField.value = 'password'
    passwordInput.value?.focus()
    return
  }
  if (password.value.length > PASSWORD_MAX_LENGTH) {
    error.value = `La contraseña no puede superar ${PASSWORD_MAX_LENGTH} caracteres.`
    errorField.value = 'password'
    passwordInput.value?.focus()
    return
  }
  if (confirmPassword.value !== password.value) {
    error.value = 'Las contraseñas no coinciden.'
    errorField.value = 'confirmPassword'
    confirmPasswordInput.value?.focus()
    return
  }

  pending.value = true
  try {
    const { error: err } = await authClient.emailOtp.resetPassword({
      email: normalizedEmail,
      otp: trimmedCode,
      password: password.value,
    })
    if (err) {
      const described = describeResetError(err)
      error.value = described.message
      errorField.value = described.field
      if (described.field === 'code') codeInput.value?.focus()
      else if (described.field === 'password') passwordInput.value?.focus()
      return
    }
    clearSensitiveInputs()
    emit('resetComplete', normalizedEmail)
  }
  catch {
    error.value = 'No hay conexión con el servidor. Intenta de nuevo.'
    errorField.value = 'form'
  }
  finally {
    pending.value = false
  }
}

function changeEmail() {
  step.value = 'email'
  clearSensitiveInputs()
  error.value = null
  errorField.value = null
  notice.value = null
  nextTick(() => emailInput.value?.focus())
}
</script>

<template>
  <div class="surface-panel p-6">
    <p v-if="notice" class="alert alert-info alert-soft mb-4" role="status">
      <MailCheck aria-hidden="true" />{{ notice }}
    </p>
    <p v-if="error" :id="errorId" class="alert alert-error alert-soft mb-4" role="alert">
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
          :aria-invalid="emailInvalid"
          :aria-describedby="error ? errorId : undefined"
        >
      </label>

      <button type="submit" class="btn btn-primary btn-lg" :disabled="pending">
        <span v-if="pending" class="loading loading-spinner" aria-hidden="true" />
        {{ pending ? 'Enviando código…' : 'Enviar código' }}
      </button>
    </form>

    <form v-else class="flex flex-col gap-4" novalidate @submit.prevent="resetPassword">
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
          :aria-invalid="codeInvalid"
          :aria-describedby="error ? errorId : undefined"
        >
      </label>

      <div class="flex flex-col gap-1">
        <label class="floating-label">
          <span>Nueva contraseña</span>
          <input
            ref="passwordInput"
            v-model="password"
            :type="passwordInputType"
            name="newPassword"
            autocomplete="new-password"
            :minlength="PASSWORD_MIN_LENGTH"
            :maxlength="PASSWORD_MAX_LENGTH"
            required
            class="input input-lg w-full"
            placeholder="Nueva contraseña"
            :aria-invalid="passwordInvalid"
            :aria-describedby="passwordDescribedBy"
          >
        </label>
        <p :id="passwordHintId" class="text-xs text-muted-content">
          Mínimo 8 caracteres.
        </p>
      </div>

      <label class="floating-label">
        <span>Confirmar contraseña</span>
        <input
          ref="confirmPasswordInput"
          v-model="confirmPassword"
          :type="passwordInputType"
          name="confirmPassword"
          autocomplete="new-password"
          :minlength="PASSWORD_MIN_LENGTH"
          :maxlength="PASSWORD_MAX_LENGTH"
          required
          class="input input-lg w-full"
          placeholder="Confirmar contraseña"
          :aria-invalid="confirmPasswordInvalid"
          :aria-describedby="error ? errorId : undefined"
        >
      </label>

      <div>
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          :aria-label="togglePasswordsLabel"
          :aria-pressed="showPasswords"
          :disabled="pending"
          @click="showPasswords = !showPasswords"
        >
          <EyeOff v-if="showPasswords" aria-hidden="true" class="size-4" />
          <Eye v-else aria-hidden="true" class="size-4" />
          {{ togglePasswordsLabel }}
        </button>
      </div>

      <button type="submit" class="btn btn-primary btn-lg" :disabled="pending">
        <span v-if="pending" class="loading loading-spinner" aria-hidden="true" />
        {{ pending ? 'Guardando…' : 'Guardar nueva contraseña' }}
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
