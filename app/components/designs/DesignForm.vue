<script setup lang="ts">
import { ImagePlus } from '@lucide/vue'
import type { DesignDto } from '#shared/types'

const props = defineProps<{ design?: DesignDto | null }>()
const emit = defineEmits<{ saved: [DesignDto] }>()

const MAX_BYTES = 5 * 1024 * 1024
const ACCEPT = 'image/jpeg,image/png,image/webp'

const form = reactive({ title: '', description: '', imageAlt: '' })
const file = ref<File | null>(null)
const preview = ref<string | null>(null)
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
const uid = useId()

function reset() {
  const d = props.design
  Object.assign(form, { title: d?.title ?? '', description: d?.description ?? '', imageAlt: d?.imageAlt ?? '' })
  setFile(null)
}
watch(() => props.design, reset, { immediate: true })
onBeforeUnmount(() => preview.value && URL.revokeObjectURL(preview.value))

const pending = ref(false)
const error = ref<string | null>(null)
const errors = ref<Record<string, string>>({})

function setFile(f: File | null) {
  if (preview.value) URL.revokeObjectURL(preview.value)
  file.value = f
  preview.value = f ? URL.createObjectURL(f) : null
  if (!f && fileInput.value) fileInput.value.value = ''
}

function onFile(event: Event) {
  errors.value.image = ''
  const f = (event.target as HTMLInputElement).files?.[0] ?? null
  if (f && f.size > MAX_BYTES) {
    errors.value.image = 'La imagen supera el máximo de 5 MB.'
    setFile(null)
    return
  }
  setFile(f)
}

async function submit() {
  error.value = null
  errors.value = {}
  if (!props.design && !file.value) {
    errors.value.image = 'Selecciona una imagen.'
    return
  }
  const body = new FormData()
  body.set('title', form.title)
  body.set('description', form.description)
  body.set('imageAlt', form.imageAlt)
  if (file.value) body.set('image', file.value)
  pending.value = true
  try {
    const saved = props.design
      ? await $fetch<DesignDto>(`/api/admin/designs/${props.design.id}`, { method: 'PUT', body })
      : await $fetch<DesignDto>('/api/admin/designs', { method: 'POST', body })
    emit('saved', saved)
    if (!props.design) reset()
  }
  catch (err) {
    // Nothing is presented as saved on failure.
    errors.value = fieldErrors(err)
    error.value = errorMessage(err, 'No se pudo guardar el diseño.')
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <form class="grid gap-4 md:grid-cols-[14rem_1fr]" novalidate @submit.prevent="submit">
    <div class="flex flex-col gap-2">
      <div class="aspect-square overflow-hidden rounded-box border border-dashed border-base-300 bg-base-200">
        <img v-if="preview" :src="preview" :alt="form.imageAlt || 'Vista previa'" class="size-full object-cover">
        <img v-else-if="design" :src="design.imageUrl" :alt="design.imageAlt" class="size-full object-cover">
        <div v-else class="grid size-full place-items-center text-muted-content">
          <ImagePlus class="size-10" aria-hidden="true" />
        </div>
      </div>
      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium">{{ design ? 'Reemplazar imagen (opcional)' : 'Imagen' }}</span>
        <input
          ref="fileInput"
          type="file"
          :accept="ACCEPT"
          class="file-input file-input-sm w-full"
          :aria-invalid="!!errors.image"
          :aria-describedby="`${uid}-img-help`"
          @change="onFile"
        >
        <span :id="`${uid}-img-help`" :class="['text-sm', errors.image ? 'text-error' : 'text-description']">
          {{ errors.image || 'JPG, PNG o WebP, máximo 5 MB.' }}
        </span>
      </label>
    </div>
    <div class="flex flex-col gap-3">
      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium">Título</span>
        <input v-model="form.title" class="input w-full" maxlength="120" required :aria-invalid="!!errors.title">
        <span v-if="errors.title" class="text-sm text-error">{{ errors.title }}</span>
      </label>
      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium">Descripción</span>
        <textarea v-model="form.description" class="textarea w-full" rows="3" maxlength="2000" />
      </label>
      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium">Descripción de la imagen (texto alternativo)</span>
        <input v-model="form.imageAlt" class="input w-full" maxlength="300" required placeholder="Uñas largas almendradas en rosa con flores blancas" :aria-invalid="!!errors.imageAlt">
        <span v-if="errors.imageAlt" class="text-sm text-error">{{ errors.imageAlt }}</span>
      </label>
      <p v-if="error" class="alert alert-error alert-soft" role="alert">
        {{ error }}
      </p>
      <div>
        <button type="submit" class="btn btn-primary" :disabled="pending">
          <span v-if="pending" class="loading loading-spinner" aria-hidden="true" />
          {{ pending ? 'Guardando…' : design ? 'Guardar cambios' : 'Guardar como borrador' }}
        </button>
      </div>
    </div>
  </form>
</template>
