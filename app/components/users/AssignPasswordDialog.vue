<script setup lang="ts">
import { CircleAlert, Eye, EyeOff } from '@lucide/vue'

interface TargetUser {
  id: string
  email: string
}

type ErrorField = 'newPassword' | 'confirmPassword' | 'form' | null

const PASSWORD_MIN_LENGTH = 8
const PASSWORD_MAX_LENGTH = 128

const props = defineProps<{ user: TargetUser | null }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ assigned: [email: string] }>()

const newPassword = shallowRef('')
const confirmPassword = shallowRef('')
const showPasswords = shallowRef(false)
const pending = shallowRef(false)
const error = shallowRef<string | null>(null)
const errorField = shallowRef<ErrorField>(null)

const newPasswordInput = useTemplateRef<HTMLInputElement>('newPasswordInput')
const confirmPasswordInput = useTemplateRef<HTMLInputElement>('confirmPasswordInput')

const newPasswordId = useId()
const confirmPasswordId = useId()
const hintId = useId()
const errorId = useId()

const passwordInputType = computed(() => (showPasswords.value ? 'text' : 'password'))
const toggleLabel = computed(() => (showPasswords.value ? 'Ocultar contraseñas' : 'Mostrar contraseñas'))
const newPasswordInvalid = computed(() => errorField.value === 'newPassword' || errorField.value === 'form')
const confirmPasswordInvalid = computed(() => errorField.value === 'confirmPassword' || errorField.value === 'form')
const newPasswordDescribedBy = computed(() => (error.value ? `${hintId} ${errorId}` : hintId))
const confirmPasswordDescribedBy = computed(() => (error.value ? errorId : undefined))

function resetForm() {
  newPassword.value = ''
  confirmPassword.value = ''
  showPasswords.value = false
  error.value = null
  errorField.value = null
}

watch([open, () => props.user?.id], () => {
  resetForm()
})

async function submit() {
  const target = props.user
  if (!target || pending.value) return

  error.value = null
  errorField.value = null

  if (!newPassword.value) {
    error.value = 'Escribe una contraseña.'
    errorField.value = 'newPassword'
    newPasswordInput.value?.focus()
    return
  }
  if (newPassword.value.length < PASSWORD_MIN_LENGTH) {
    error.value = `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`
    errorField.value = 'newPassword'
    newPasswordInput.value?.focus()
    return
  }
  if (newPassword.value.length > PASSWORD_MAX_LENGTH) {
    error.value = `La contraseña no puede superar ${PASSWORD_MAX_LENGTH} caracteres.`
    errorField.value = 'newPassword'
    newPasswordInput.value?.focus()
    return
  }
  if (confirmPassword.value !== newPassword.value) {
    error.value = 'Las contraseñas no coinciden.'
    errorField.value = 'confirmPassword'
    confirmPasswordInput.value?.focus()
    return
  }

  pending.value = true
  try {
    await $fetch(`/api/admin/users/${encodeURIComponent(target.id)}/password`, {
      method: 'POST',
      body: { newPassword: newPassword.value },
    })
    const email = target.email
    resetForm()
    open.value = false
    emit('assigned', email)
  }
  catch (err) {
    const fields = fieldErrors(err)
    if (fields.newPassword) {
      error.value = fields.newPassword
      errorField.value = 'newPassword'
      newPasswordInput.value?.focus()
    }
    else {
      error.value = errorMessage(err, 'No se pudo asignar la contraseña.')
      errorField.value = 'form'
    }
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <AppModalDialog v-model:open="open" title="Asignar contraseña">
    <p v-if="user" class="text-sm text-description">
      Define o reemplaza la contraseña de <strong class="font-semibold text-base-content">{{ user.email }}</strong> para que pueda iniciar sesión con correo y contraseña.
    </p>

    <p v-if="error" :id="errorId" class="alert alert-error alert-soft" role="alert">
      <CircleAlert aria-hidden="true" />{{ error }}
    </p>

    <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <div class="flex flex-col gap-1">
        <label class="text-sm font-medium" :for="newPasswordId">Nueva contraseña</label>
        <input
          :id="newPasswordId"
          ref="newPasswordInput"
          v-model="newPassword"
          :type="passwordInputType"
          name="newPassword"
          autocomplete="new-password"
          :minlength="PASSWORD_MIN_LENGTH"
          :maxlength="PASSWORD_MAX_LENGTH"
          required
          class="input w-full"
          :aria-invalid="newPasswordInvalid"
          :aria-describedby="newPasswordDescribedBy"
        >
        <p :id="hintId" class="text-xs text-muted-content">
          Entre 8 y 128 caracteres.
        </p>
      </div>

      <div class="flex flex-col gap-1">
        <label class="text-sm font-medium" :for="confirmPasswordId">Confirmar contraseña</label>
        <input
          :id="confirmPasswordId"
          ref="confirmPasswordInput"
          v-model="confirmPassword"
          :type="passwordInputType"
          name="confirmPassword"
          autocomplete="new-password"
          :minlength="PASSWORD_MIN_LENGTH"
          :maxlength="PASSWORD_MAX_LENGTH"
          required
          class="input w-full"
          :aria-invalid="confirmPasswordInvalid"
          :aria-describedby="confirmPasswordDescribedBy"
        >
      </div>

      <div>
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          :aria-pressed="showPasswords"
          :disabled="pending"
          @click="showPasswords = !showPasswords"
        >
          <EyeOff v-if="showPasswords" aria-hidden="true" class="size-4" />
          <Eye v-else aria-hidden="true" class="size-4" />
          {{ toggleLabel }}
        </button>
      </div>

      <div class="flex flex-wrap justify-end gap-2 pt-1">
        <button type="button" class="btn btn-ghost" :disabled="pending" @click="open = false">
          Cancelar
        </button>
        <button type="submit" class="btn btn-primary" :disabled="pending">
          <span v-if="pending" class="loading loading-spinner" aria-hidden="true" />
          {{ pending ? 'Guardando…' : 'Guardar contraseña' }}
        </button>
      </div>
    </form>
  </AppModalDialog>
</template>
