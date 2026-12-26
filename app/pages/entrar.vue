<script setup lang="ts">
useSeoMeta({ title: 'Entrar', robots: 'noindex' })

const route = useRoute()
const { user, refresh } = useCurrentUser()

type AuthMethod = 'password' | 'otp' | 'reset'
const method = shallowRef<AuthMethod>('password')
const prefilledEmail = shallowRef('')
const resetNotice = shallowRef<string | null>(null)

/** Only same-site relative redirects are honoured. */
const redirectTo = computed(() => {
  const r = route.query.redirect
  return typeof r === 'string' && r.startsWith('/') && !r.startsWith('//') ? r : null
})

const heading = computed(() =>
  method.value === 'reset' ? 'Restablecer contraseña' : 'Entrar',
)

const description = computed(() => {
  if (method.value === 'reset') {
    return 'Te enviaremos un código de 6 dígitos a tu correo para elegir una nueva contraseña.'
  }
  return method.value === 'password'
    ? 'Inicia sesión o crea tu cuenta con tu correo y contraseña.'
    : 'Usa tu correo; te enviaremos un código de un solo uso. Si es tu primera vez, creamos tu cuenta.'
})

function destination() {
  if (redirectTo.value) return redirectTo.value
  return user.value && user.value.role !== 'client' ? '/panel' : '/mis-citas'
}

async function onSignedIn() {
  await refresh()
  await navigateTo(destination(), { replace: true })
}

function onForgotPassword(typedEmail: string) {
  prefilledEmail.value = typedEmail.trim()
  resetNotice.value = null
  method.value = 'reset'
}

function onPasswordReset(email: string) {
  prefilledEmail.value = email
  resetNotice.value = 'Actualizamos tu contraseña. Ya puedes iniciar sesión con tu nueva contraseña.'
  method.value = 'password'
}

function showPasswordForm() {
  resetNotice.value = null
  method.value = 'password'
}

function showOtpForm() {
  resetNotice.value = null
  method.value = 'otp'
}

if (user.value) await navigateTo(destination(), { replace: true })
</script>

<template>
  <div class="mx-auto flex max-w-md flex-col gap-6 py-6">
    <div class="flex flex-col gap-2 text-center">
      <h1 class="page-title">
        {{ heading }}
      </h1>
      <p class="text-description">
        {{ description }}
      </p>
    </div>

    <AuthPasswordForm
      v-if="method === 'password'"
      :initial-email="prefilledEmail"
      :initial-notice="resetNotice"
      @signed-in="onSignedIn"
      @forgot-password="onForgotPassword"
    />
    <AuthOtpForm v-else-if="method === 'otp'" @signed-in="onSignedIn" />
    <AuthResetPasswordForm
      v-else
      :initial-email="prefilledEmail"
      @reset-complete="onPasswordReset"
    />

    <div class="flex flex-col items-center gap-3 text-center">
      <template v-if="method === 'password'">
        <p class="text-description">
          ¿Prefieres entrar sin contraseña o creaste tu cuenta con código?
        </p>
        <button
          type="button"
          class="btn btn-outline w-full"
          @click="showOtpForm"
        >
          Entrar con código por correo
        </button>
      </template>
      <button
        v-else-if="method === 'otp'"
        type="button"
        class="btn btn-outline w-full"
        @click="showPasswordForm"
      >
        Usar correo y contraseña
      </button>
      <button
        v-else
        type="button"
        class="btn btn-outline w-full"
        @click="showPasswordForm"
      >
        Volver a iniciar sesión
      </button>
    </div>
  </div>
</template>
