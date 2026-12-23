import tailwindcss from '@tailwindcss/vite'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  runtimeConfig: {
    // Server-only provider settings; overridden at runtime by NUXT_* env vars (see .env.example).
    databaseUrl: '',
    databasePoolMax: 10,
    authUrl: '',
    authCookieSecret: '',
    authSessionTtl: 60,
    resendApiKey: '',
    emailFrom: '',
    awsEndpointUrlS3: '',
    awsAccessKeyId: '',
    awsSecretAccessKey: '',
    awsRegion: '',
    bucket: '',
  },
  modules: [
    '@nuxt/fonts',
  ],
  app: {
    head: {
      htmlAttrs: { lang: 'es-MX' },
      title: 'Yunis Nails',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Diseños de uñas y citas en Yunis Nails.' },
      ],
    },
  },
  fonts: {
    defaults: {
      subsets: ['latin', 'latin-ext'],
      styles: ['normal'],
    },
    families: [
      {
        name: 'Montserrat',
        provider: 'google',
        weights: ['300 800'],
        global: true,
      },
    ],
  },
  css: [
    '~/assets/css/globals.css',
  ],
  routeRules: {
    // Public catalog and images must never be served from a cache (see design: unpublish revokes access).
    '/catalogo/**': { headers: { 'cache-control': 'no-store' } },
    '/catalogo': { headers: { 'cache-control': 'no-store' } },
    '/api/catalog/**': { headers: { 'cache-control': 'no-store' } },
    '/api/**': { headers: { 'cache-control': 'no-store' } },
    '/panel/**': { headers: { 'cache-control': 'no-store' } },
  },
  nitro: {
    // E2E-only identity injection; included solely in builds made with YUNIS_TEST_AUTH=1.
    plugins: process.env.YUNIS_TEST_AUTH === '1' ? ['~~/test/support/test-auth.plugin.ts'] : [],
    output: process.env.YUNIS_TEST_AUTH === '1' ? { dir: '.output-e2e' } : undefined,
    experimental: {
      // Lets the Neon Auth server toolkit read the current request via useEvent().
      asyncContext: true,
    },
  },
  vite: {
    plugins: [tailwindcss({ optimize: true })],
  },
})
