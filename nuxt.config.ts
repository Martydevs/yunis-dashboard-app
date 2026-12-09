import tailwindcss from "@tailwindcss/vite"

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  modules: [
    "@nuxt/fonts",
    "@nuxt/icon"
  ],
  fonts: {
    defaults: {
      subsets: ['latin', 'latin-ext'],
      styles: ['normal'],
    },

    families: [
      {
        name: 'Open Sans',
        provider: 'google',
        weights: ['300 800'],
        global: true,
      },
      {
        name: 'Geist Mono',
        provider: 'google',
        weights: ['100 900'],
        global: true,
      },
    ],
  },
  icon: {
    mode: 'svg',
    size: '1em',

    provider: 'none',
    serverBundle: false,

    clientBundle: {
      scan: true,
      sizeLimitKb: 256,
    },
  },
  css: [
    '~/assets/css/globals.css',
  ],
  vite: {
    plugins: [tailwindcss({optimize: true})]
  }
})
