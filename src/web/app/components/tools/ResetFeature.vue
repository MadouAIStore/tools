<script setup lang="ts">
import { RESET_TOOL } from '~/utils/tool-directory'

const { t } = useI18n()
</script>

<template>
  <NuxtLink :to="RESET_TOOL.path" class="reset-feature group" aria-labelledby="reset-tool-title">
    <img :src="'/art/tools/ai-reset.webp'" alt="" width="1200" height="800" fetchpriority="high" class="reset-art" />
    <div class="reset-copy">
      <h2 id="reset-tool-title" class="text-[clamp(2rem,3.6vw,3.2rem)] leading-tight font-semibold tracking-tight text-white">
        {{ t(RESET_TOOL.title) }}
      </h2>
      <p class="mt-3 max-w-sm text-base leading-relaxed text-[#eef0fc]">{{ t(RESET_TOOL.summary) }}</p>
      <span class="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-[#303d79] group-hover:bg-[#ecedff]">
        <Icon name="lucide:history" class="size-4" aria-hidden="true" />{{ t('tools.openResets') }}
      </span>
    </div>
  </NuxtLink>
</template>

<style scoped>
.reset-feature {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  overflow: hidden;
  min-height: 17rem;
  border-radius: 1.5rem;
  background: #323b77;
}
.reset-art {
  position: absolute;
  z-index: -1;
  inset-block: 0;
  right: 0;
  width: min(58%, 28.5rem);
  height: 100%;
  object-fit: cover;
  object-position: 70% 50%;
  mask-image: linear-gradient(to right, transparent, black 28%);
}
.reset-copy {
  width: 54%;
  padding: 2.25rem clamp(1.5rem, 4vw, 3.25rem);
}
@media (max-width: 42rem) {
  .reset-feature { min-height: 0; border-radius: 1.25rem; }
  .reset-art {
    inset-block: 0 auto;
    width: 100%;
    height: 10rem;
    object-position: right 35%;
    mask-image: linear-gradient(to bottom, black 65%, transparent);
  }
  .reset-copy { width: 100%; padding: 8.25rem 1.375rem 1.5rem; }
}
</style>
