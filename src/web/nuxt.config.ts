export default defineNuxtConfig({
  srcDir: '.',
  dir: {
    pages: 'app/pages',
    layouts: 'app/layouts',
    middleware: 'app/middleware',
    modules: 'modules',
    public: 'public',
    assets: 'app/assets',
  },
  modules: ['@nuxt/icon'],
  css: ['~/app/assets/css/tools.css'],
  components: [{ path: '~/app/components', pathPrefix: false }],
  imports: { dirs: ['app/composables', 'app/utils'] },
  runtimeConfig: { public: { siteOrigin: '' } },
  app: { head: { title: 'MadouAI Tools', meta: [{ name: 'description', content: 'Open-source MadouAI tools' }] } },
  devtools: { enabled: false },
  typescript: { strict: true, typeCheck: false },
})
