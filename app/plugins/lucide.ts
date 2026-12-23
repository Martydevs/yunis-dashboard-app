import { setLucideProps } from '@lucide/vue'

export default defineNuxtPlugin(() => {
  setLucideProps({
    size: '1em',
    strokeWidth: 2,
  })
})
