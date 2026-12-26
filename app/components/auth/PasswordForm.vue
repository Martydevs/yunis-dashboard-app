<script setup lang="ts">
import { CircleAlert, MailCheck } from '@lucide/vue'

const props = defineProps<{
  initialEmail?: string
  initialNotice?: string | null
}>()

const emit = defineEmits<{
  signedIn: []
  forgotPassword: [email: string]
}>()

type Mode = 'sign-in' | 'sign-up'
type ErrorField = 'email' | 'password' | 'form' | null

interface AuthErrorLike {
  status?: number
  code?: string
  message?: string
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const PASSWORD_MIN_LENGTH = 8
const PASSWORD_MAX_LENGTH = 128

const mode = shallowRef<Mode>('sign-in')
const email = shallowRef(props.initialEmail?.trim() ?? '')
const password = shallowRef('')
const name = shallowRef('')
const pending = shallowRef(false)
const error = shallowRef<string | null>(null)
const errorField = shallowRef<ErrorField>(null)
const notice = shallowRef<string | null>(props.initialNotice ?? null)
const noticeKind = shallowRef<'info' | 'success'>(props.initialNotice ? 'success' : 'info')

const emailInput = useTemplateRef<HTMLInputElement>('emailInput')
const passwordInput = useTemplateRef<HTMLInputElement>('passwordInput')

watch(() => props.initialEmail, (value) => {
  if (typeof value === 'string' && value.trim()) {
    email.value = value.trim()
  }
})

watch(() => props.initialNotice, (value) => {
  if (value) {
    notice.value = value
    noticeKind.value = 'success'
  }
})

const isSignUp = computed(() => mode.value === 'sign-up')
const submitLabel = computed(() => (isSignUp.value ? 'Crear cuenta' : 'Entrar'))
const pendingLabel = computed(() => (isSignUp.value ? 'Creando cuenta…' : 'Entrando…'))
const passwordAutocomplete = computed(() => (isSignUp.value ? 'new-password' : 'current-password'))
const emailInvalid = computed(() => errorField.value === 'email' || errorField.value === 'form')
const passwordInvalid = computed(() => errorField.value === 'password' || errorField.value === 'form')
const passwordDescribedBy = computed(() => {
  const ids: string[] = []
  if (isSignUp.value) ids.push('password-hint')
  if (error.value) ids.push('password-error')
  return ids.length ? ids.join(' ') : undefined
})

function rateLimitMessage(err: AuthErrorLike) {
  return err.message && /[áéíóúñ]|demasiad/i.test(err.message)
    ? err.message
    : 'Demasiados intentos. Espera unos minutos e intenta de nuevo.'
}

function describeSignInError(err: AuthErrorLike | null | undefined) {
  if (!err) return 'Correo o contraseña incorrectos.'
  if (err.status === 429) return rateLimitMessage(err)
  switch (err.code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
      return 'Correo o contraseña incorrectos.'
    case 'EMAIL_NOT_VERIFIED':
      return 'Tu correo aún no está verificado. Revisa tu bandeja o entra con un código por correo.'
  }
  if (err.status && err.status >= 500) {
    return 'No pudimos iniciar sesión en este momento. Intenta de nuevo.'
  }
  return 'Correo o contraseña incorrectos.'
}

function describeSignUpError(err: AuthErrorLike | null | undefined) {
  if (!err) return 'No pudimos crear tu cuenta. Intenta de nuevo.'
  if (err.status === 429) return rateLimitMessage(err)
  switch (err.code) {
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return 'Ya existe una cuenta con este correo. Inicia sesión o usa el código por correo.'
    case 'PASSWORD_TOO_SHORT':
      return `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`
    case 'PASSWORD_TOO_LONG':
      return `La contraseña no puede superar ${PASSWORD_MAX_LENGTH} caracteres.`
    case 'EMAIL_NOT_VERIFIED':
      return 'Tu correo aún no está verificado. Revisa tu bandeja o entra con un código por correo.'
  }
  return err.message && /[áéíóúñ¿¡]/i.test(err.message)
    ? err.message
    : 'No pudimos crear tu cuenta. Intenta de nuevo.'
}

function setMode(next: Mode) {
  if (mode.value === next) return
  mode.value = next
  password.value = ''
  error.value = null
  errorField.value = null
  notice.value = null
}

async function submit() {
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

  if (!password.value) {
    error.value = isSignUp.value ? 'Escribe una contraseña.' : 'Escribe tu contraseña.'
    errorField.value = 'password'
    passwordInput.value?.focus()
    return
  }

  if (isSignUp.value) {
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
  }

  pending.value = true
  try {
    if (isSignUp.value) {
      const trimmedName = name.value.trim()
      const { data, error: err } = await authClient.signUp.email({
        email: normalizedEmail,
        password: password.value,
        name: trimmedName || normalizedEmail.split('@')[0] || 'Cliente',
      })
      if (err) {
        error.value = describeSignUpError(err)
        errorField.value = err.code === 'PASSWORD_TOO_SHORT' || err.code === 'PASSWORD_TOO_LONG' ? 'password' : 'form'
        return
      }
      if (data && 'token' in data && data.token === null) {
        noticeKind.value = 'info'
        notice.value = 'Creamos tu cuenta. Revisa tu correo para verificarla o entra con un código por correo.'
        password.value = ''
        return
      }
      emit('signedIn')
    }
    else {
      const { error: err } = await authClient.signIn.email({
        email: normalizedEmail,
        password: password.value,
      })
      if (err) {
        error.value = describeSignInError(err)
        errorField.value = 'form'
        return
      }
      emit('signedIn')
    }
  }
  catch {
    error.value = 'No hay conexión con el servidor. Intenta de nuevo.'
    errorField.value = 'form'
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="surface-panel p-6">
    <div class="mb-5 grid grid-cols-2 gap-1 rounded-field bg-base-200 p-1" role="group" aria-label="Tipo de acceso">
      <button
        type="button"
        class="btn btn-sm"
        :class="isSignUp ? 'btn-ghost' : 'btn-primary'"
        :aria-pressed="!isSignUp"
        :disabled="pending"
        @click="setMode('sign-in')"
      >
        Iniciar sesión
      </button>
      <button
        type="button"
        class="btn btn-sm"
        :class="isSignUp ? 'btn-primary' : 'btn-ghost'"
        :aria-pressed="isSignUp"
        :disabled="pending"
        @click="setMode('sign-up')"
      >
        Crear cuenta
      </button>
    </div>

    <p
      v-if="notice"
      class="alert alert-soft mb-4"
      :class="noticeKind === 'success' ? 'alert-success' : 'alert-info'"
      role="status"
    >
      <MailCheck aria-hidden="true" />{{ notice }}
    </p>
    <p v-if="error" id="password-error" class="alert alert-error alert-soft mb-4" role="alert">
      <CircleAlert aria-hidden="true" />{{ error }}
    </p>

    <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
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
          :aria-describedby="error ? 'password-error' : undefined"
        >
      </label>

      <div class="flex flex-col gap-1">
        <label class="floating-label">
          <span>Contraseña</span>
          <input
            ref="passwordInput"
            v-model="password"
            type="password"
            name="password"
            :autocomplete="passwordAutocomplete"
            :minlength="isSignUp ? PASSWORD_MIN_LENGTH : undefined"
            :maxlength="isSignUp ? PASSWORD_MAX_LENGTH : undefined"
            required
            class="input input-lg w-full"
            placeholder="Contraseña"
            :aria-invalid="passwordInvalid"
            :aria-describedby="passwordDescribedBy"
          >
        </label>
        <p v-if="isSignUp" id="password-hint" class="text-xs text-muted-content">
          Mínimo 8 caracteres.
        </p>
        <button
          v-else
          type="button"
          class="btn btn-link btn-sm self-end px-0 font-normal text-muted-content no-underline hover:text-primary"
          :disabled="pending"
          @click="emit('forgotPassword', email)"
        >
          ¿Olvidaste tu contraseña?
        </button>
      </div>

      <label v-if="isSignUp" class="floating-label">
        <span>Tu nombre (opcional)</span>
        <input
          v-model="name"
          type="text"
          name="name"
          autocomplete="name"
          maxlength="120"
          class="input input-lg w-full"
          placeholder="Tu nombre (opcional)"
        >
      </label>

      <button type="submit" class="btn btn-primary btn-lg" :disabled="pending">
        <span v-if="pending" class="loading loading-spinner" aria-hidden="true" />
        {{ pending ? pendingLabel : submitLabel }}
      </button>
    </form>
  </div>
</template>
