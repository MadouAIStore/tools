export default defineNuxtConfig({
  srcDir: 'app/',
  dir: {
    pages: 'pages',
    layouts: 'layouts',
    middleware: 'middleware',
    modules: 'modules',
    public: '../public',
    assets: 'assets',
  },
  modules: ['@nuxt/icon'],
  css: ['~/assets/css/tools.css'],
  components: [{ path: '~/components', pathPrefix: false }],
  imports: { dirs: ['composables', 'utils'] },
  runtimeConfig: { public: { siteOrigin: '', apiBase: '/api' } },
  app: { head: { title: 'MadouAI Tools', meta: [{ name: 'description', content: 'Open-source MadouAI tools' }] } },
  devtools: { enabled: false },
  typescript: { strict: true, typeCheck: false },
})
