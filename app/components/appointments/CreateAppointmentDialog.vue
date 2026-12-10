<script setup lang="ts">
const props = defineProps<{ timezone: string, busy: boolean, initial: { startsAt: string, endsAt: string } | null }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ create: [body: { clientName: string, clientEmail?: string, startsAt: string, endsAt: string, notes: string }] }>()

const form = reactive({ clientName: '', clientEmail: '', start: '', end: '', notes: '' })
const localError = ref<string | null>(null)

watch(open, (isOpen) => {
  if (!isOpen) return
  const init = props.initial
  Object.assign(form, {
    clientName: '',
    clientEmail: '',
    notes: '',
    start: init ? isoToSalonInput(init.startsAt, props.timezone) : '',
    end: init ? isoToSalonInput(init.endsAt, props.timezone) : '',
  })
  localError.value = null
}, { immediate: true })

function submit() {
  const startsAt = salonInputToIso(form.start, props.timezone)
  const endsAt = salonInputToIso(form.end, props.timezone)
  if (!form.clientName.trim()) {
    localError.value = 'Escribe el nombre.'
    return
  }
  if (!startsAt || !endsAt || endsAt <= startsAt) {
    localError.value = 'Revisa el inicio y el fin.'
    return
  }
  emit('create', { clientName: form.clientName.trim(), clientEmail: form.clientEmail.trim() || undefined, startsAt, endsAt, notes: form.notes })
}
</script>

<template>
  <AppModalDialog v-model:open="open" title="Nueva cita confirmada">
    <form class="flex flex-col gap-3" @submit.prevent="submit">
      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium">Nombre</span>
        <input v-model="form.clientName" class="input w-full" maxlength="120" required autocomplete="off">
      </label>
      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium">Correo (opcional)</span>
        <input v-model="form.clientEmail" type="email" class="input w-full" maxlength="254" autocomplete="off">
      </label>
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="flex flex-col gap-1">
          <span class="text-sm font-medium">Inicio ({{ timezone }})</span>
          <input v-model="form.start" type="datetime-local" class="input w-full" required>
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-sm font-medium">Fin</span>
          <input v-model="form.end" type="datetime-local" class="input w-full" required>
        </label>
      </div>
      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium">Notas</span>
        <textarea v-model="form.notes" class="textarea w-full" rows="2" maxlength="1000" />
      </label>
      <p v-if="localError" class="text-sm text-error" role="alert">
        {{ localError }}
      </p>
      <button type="submit" class="btn btn-primary" :disabled="busy">
        <span v-if="busy" class="loading loading-spinner" aria-hidden="true" />Crear cita
      </button>
    </form>
  </AppModalDialog>
</template>
