<script setup lang="ts">
/**
 * Standalone shell shared by the four public tools.
 * The shop site adds related articles and products around this component. The
 * open-source export keeps the tool UI independent from that private catalog.
 */
defineProps<{
  title: string
  description: string
  icon: string
  tool: 'totp' | 'outlook' | 'gmail' | 'ai-reset'
  privacy?: string
  wide?: boolean
  bare?: boolean
}>()
const { t } = useI18n()
</script>

<template>
  <main :class="wide ? 'tool-shell tool-shell-wide' : 'tool-shell'">
    <slot name="header">
      <header class="tool-header">
        <NuxtLink to="/tools" class="tool-back">← {{ t('tools.all') }}</NuxtLink>
        <div class="tool-title-row">
          <span class="tool-icon" aria-hidden="true"><Icon :name="icon" /></span>
          <h1>{{ title }}</h1>
        </div>
        <p class="tool-description">{{ description }}</p>
      </header>
    </slot>

    <div v-if="bare" class="tool-body tool-body-bare"><slot /></div>
    <section v-else class="tool-body"><slot /></section>
    <p class="tool-privacy">🔒 {{ privacy ?? t('tools.privacy') }}</p>
    <div v-if="$slots.after" class="tool-after"><slot name="after" /></div>
  </main>
</template>

<style scoped>
.tool-shell { max-width: 52rem; margin: 0 auto; padding: 2rem 1rem 4rem; color: #0f172a; }
.tool-shell-wide { max-width: 80rem; }
.tool-header { margin-bottom: 2rem; }
.tool-back { color: #64748b; text-decoration: none; }
.tool-back:hover { color: #0f172a; }
.tool-title-row { display: flex; align-items: center; gap: .75rem; margin-top: 1.5rem; }
.tool-title-row h1 { margin: 0; font-size: clamp(1.8rem, 4vw, 2.75rem); line-height: 1.15; }
.tool-icon { display: grid; place-items: center; width: 2.5rem; height: 2.5rem; border-radius: .75rem; background: #f1f5f9; font-size: 1.25rem; }
.tool-description { max-width: 48rem; margin: 1rem 0 0; color: #64748b; line-height: 1.65; }
.tool-body { padding: 1.25rem; border: 1px solid #e2e8f0; border-radius: 1rem; background: #fff; }
.tool-body-bare { padding: 0; border: 0; background: transparent; }
.tool-privacy { margin: .75rem 0 0; color: #64748b; font-size: .8rem; }
.tool-after { display: grid; gap: 3rem; margin-top: 4rem; }
</style>
