export default defineNuxtConfig({
  buildDir: process.env.OPENKLINE_FRAMEWORK_BUILD_DIR ?? ".nuxt",
  compatibilityDate: "2026-12-01",
  devtools: { enabled: false },
  vite: { cacheDir: process.env.OPENKLINE_FRAMEWORK_VITE_CACHE_DIR ?? "node_modules/.cache/vite" },
  app: { head: { title: "OpenKline Nuxt integration" } },
});
