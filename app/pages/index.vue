<script setup lang="ts">
import { CalendarCheck, CalendarPlus, Images, Mail, Search } from '@lucide/vue'

useSeoMeta({
  title: 'Yunis Nails',
  description: 'Descubre nuestros diseños de uñas y solicita tu cita en línea.',
})
</script>

<template>
  <div class="flex flex-col gap-12">
    <section class="grid items-center gap-8 rounded-box bg-base-200 px-6 py-12 sm:px-10 md:grid-cols-2">
      <div class="flex flex-col gap-5">
        <p class="badge badge-secondary">Salón de uñas</p>
        <h1 class="text-4xl font-extrabold leading-tight sm:text-5xl">
          Uñas que hablan <span class="text-primary">por ti</span>.
        </h1>
        <p class="max-w-prose text-lg text-muted-content">
          Explora los diseños de Yunis Nails sin crear cuenta y solicita tu cita cuando encuentres el ideal.
        </p>
        <div class="flex flex-wrap gap-3">
          <NuxtLink to="/catalogo" class="btn btn-primary">
            <Images aria-hidden="true" />Ver catálogo
          </NuxtLink>
          <NuxtLink to="/reservar" class="btn btn-outline">
            <CalendarPlus aria-hidden="true" />Solicitar cita
          </NuxtLink>
        </div>
      </div>
      <ul class="grid gap-4" aria-label="Cómo funciona">
        <li class="surface-panel flex gap-4 p-5">
          <Search class="size-6 shrink-0 text-primary" aria-hidden="true" />
          <div><p class="font-semibold">1. Elige un diseño</p><p class="text-description">Navega el catálogo público.</p></div>
        </li>
        <li class="surface-panel flex gap-4 p-5">
          <Mail class="size-6 shrink-0 text-primary" aria-hidden="true" />
          <div><p class="font-semibold">2. Entra con tu cuenta</p><p class="text-description">Usa tu correo y contraseña, o pide un código por correo.</p></div>
        </li>
        <li class="surface-panel flex gap-4 p-5">
          <CalendarCheck class="size-6 shrink-0 text-primary" aria-hidden="true" />
          <div><p class="font-semibold">3. Solicita tu horario</p><p class="text-description">El salón confirma tu cita.</p></div>
        </li>
      </ul>
    </section>
  </div>
</template>
