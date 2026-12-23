<script setup lang="ts">
import { X } from '@lucide/vue'

/** Accessible modal built on the native <dialog> (focus trap, Esc to close, inert background). */
const props = defineProps<{ title: string }>()
const open = defineModel<boolean>('open', { required: true })
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const titleId = useId()

watch(open, (value) => {
  const el = dialog.value
  if (!el) return
  if (value && !el.open) el.showModal()
  if (!value && el.open) el.close()
}, { flush: 'post' })

onMounted(() => {
  if (open.value) dialog.value?.showModal()
})
</script>

<template>
  <dialog ref="dialog" class="modal modal-bottom sm:modal-middle" :aria-labelledby="titleId" @close="open = false">
    <div class="modal-box flex max-h-[90dvh] flex-col gap-4">
      <div class="flex items-start justify-between gap-2">
        <h2 :id="titleId" class="section-title">
          {{ props.title }}
        </h2>
        <button type="button" class="btn btn-ghost btn-sm btn-circle" aria-label="Cerrar" @click="open = false">
          <X aria-hidden="true" />
        </button>
      </div>
      <slot />
    </div>
    <form method="dialog" class="modal-backdrop">
      <button tabindex="-1" aria-hidden="true">
        cerrar
      </button>
    </form>
  </dialog>
</template>
