<script setup lang="ts">
const { t } = useI18n()
useHead({ title: () => t('tools.title') })
useSeoMeta({ description: () => t('tools.intro') })
</script>

<template>
  <div class="mx-auto max-w-5xl">
    <header class="mb-6 pt-2 sm:mb-8 sm:pt-4">
      <div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h1 class="text-[clamp(2.4rem,5vw,4rem)] leading-tight font-semibold tracking-tight text-slate-900">{{ t('tools.title') }}</h1>
        <p class="flex items-center gap-2 text-sm font-medium text-slate-600">
          <Icon name="lucide:lock-open" class="size-4" aria-hidden="true" />
          {{ t('tools.badge') }}
        </p>
      </div>
      <p class="mt-2 text-base leading-relaxed text-slate-600 sm:text-lg">{{ t('tools.intro') }}</p>
    </header>

    <ToolsResetFeature />
    <ToolsAccountDirectory />
  </div>
</template>
