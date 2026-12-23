<script setup lang="ts">
useSeoMeta({ title: 'Entrar', robots: 'noindex' })

const route = useRoute()
const { user, refresh } = useCurrentUser()

type AuthMethod = 'password' | 'otp'
const method = shallowRef<AuthMethod>('password')

/** Only same-site relative redirects are honoured. */
const redirectTo = computed(() => {
  const r = route.query.redirect
  return typeof r === 'string' && r.startsWith('/') && !r.startsWith('//') ? r : null
})

const description = computed(() =>
  method.value === 'password'
    ? 'Inicia sesión o crea tu cuenta con tu correo y contraseña.'
    : 'Usa tu correo; te enviaremos un código de un solo uso. Si es tu primera vez, creamos tu cuenta.',
)

function destination() {
  if (redirectTo.value) return redirectTo.value
  return user.value && user.value.role !== 'client' ? '/panel' : '/mis-citas'
}

async function onSignedIn() {
  await refresh()
  await navigateTo(destination(), { replace: true })
}

if (user.value) await navigateTo(destination(), { replace: true })
</script>

<template>
  <div class="mx-auto flex max-w-md flex-col gap-6 py-6">
    <div class="flex flex-col gap-2 text-center">
      <h1 class="page-title">
        Entrar
      </h1>
      <p class="text-description">
        {{ description }}
      </p>
    </div>

    <AuthPasswordForm v-if="method === 'password'" @signed-in="onSignedIn" />
    <AuthOtpForm v-else @signed-in="onSignedIn" />

    <div class="flex flex-col items-center gap-3 text-center">
      <p v-if="method === 'password'" class="text-description">
        ¿Prefieres entrar sin contraseña o creaste tu cuenta con código?
      </p>
      <button
        v-if="method === 'password'"
        type="button"
        class="btn btn-outline w-full"
        @click="method = 'otp'"
      >
        Entrar con código por correo
      </button>
      <button
        v-else
        type="button"
        class="btn btn-outline w-full"
        @click="method = 'password'"
      >
        Usar correo y contraseña
      </button>
    </div>
  </div>
</template>
