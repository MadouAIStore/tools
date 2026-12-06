<script setup lang="ts">
import { ACCOUNT_TOOL_GROUPS } from '~/utils/tool-directory'

const { t } = useI18n()

const groups = ACCOUNT_TOOL_GROUPS
</script>

<template>
  <div class="mt-8 sm:mt-12">
    <section v-for="group in groups" :key="group.title" class="directory-group">
      <h2 class="text-xl leading-tight font-semibold tracking-tight text-slate-900 sm:text-2xl">{{ t(group.title) }}</h2>
      <ul class="min-w-0">
        <li v-for="tool in group.tools" :key="tool.path" class="border-line not-first:border-t">
          <NuxtLink :to="tool.path" class="directory-link group" :aria-labelledby="`tool-${tool.key}`">
            <span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-panel text-slate-700 ring-1 ring-line ring-inset sm:size-11">
              <Icon :name="tool.icon" class="size-5" aria-hidden="true" />
            </span>
            <div class="min-w-0">
              <h3 :id="`tool-${tool.key}`" class="text-lg leading-snug font-semibold text-slate-900 group-hover:underline sm:text-xl">{{ t(`tools.${tool.key}.title`) }}</h3>
              <p class="mt-1 text-sm leading-relaxed text-slate-600 sm:text-base">{{ t(`tools.${tool.key}.short`) }}</p>
              <p class="mt-1 text-[13px] leading-relaxed text-slate-500">{{ t(`tools.where.${tool.where}`) }}</p>
            </div>
            <Icon name="lucide:chevron-right" class="ml-auto size-4 shrink-0 text-slate-500" aria-hidden="true" />
          </NuxtLink>
        </li>
      </ul>
    </section>


  </div>
</template>

<style scoped>
.directory-group {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2.8fr);
  gap: 1.75rem;
  padding: 1.5rem 0;
  border-top: 1px solid var(--color-line);
}
.directory-link {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem 0;
  border-radius: .5rem;
}
li:first-child .directory-link { padding-top: 0; }
li:last-child .directory-link { padding-bottom: 0; }
@media (max-width: 42rem) {
  .directory-group { grid-template-columns: minmax(0, 1fr); gap: 1rem; padding: 1.25rem 0; }
  .directory-link { gap: .75rem; }
}
</style>
