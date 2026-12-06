# Frontend tool pages

页面和组件保持 Nuxt 4 的页面结构，使用 `~/` alias。宿主应用需要启用 Vue/Nuxt 自动导入、`@nuxt/icon`，并提供 `api()`、`useI18n()`、`useToast()` 等 composables。`ToolShell.vue` 是本仓库的独立外框，不依赖商城目录、商品或文章接口。
