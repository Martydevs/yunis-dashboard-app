<script setup lang="ts">
useSeoMeta({ title: 'Entrar', robots: 'noindex' })

const route = useRoute()
const { user, refresh } = useCurrentUser()

/** Only same-site relative redirects are honoured. */
const redirectTo = computed(() => {
  const r = route.query.redirect
  return typeof r === 'string' && r.startsWith('/') && !r.startsWith('//') ? r : null
})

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
        Usa tu correo; te enviaremos un código de un solo uso. Si es tu primera vez, creamos tu cuenta.
      </p>
    </div>
    <AuthOtpForm @signed-in="onSignedIn" />
  </div>
</template>
