<script setup lang="ts">
// 工具页的常见问题：几个工具同一个样子（点开一条、其余收起）
defineProps<{ title: string; items: { q: string; a: string }[] }>()
const open = ref<number | null>(0)
</script>

<template>
  <section>
    <h2 class="text-2xl font-semibold tracking-tight text-slate-900">{{ title }}</h2>
    <div class="mt-4 divide-y divide-line border-y border-line">
      <div v-for="(item, index) in items" :key="index">
        <button
          type="button"
          class="flex w-full items-center justify-between gap-4 py-4 text-left text-[15px] font-medium text-slate-800 transition-colors hover:text-slate-950"
          :aria-expanded="open === index"
          @click="open = open === index ? null : index"
        >
          {{ item.q }}
          <Icon name="lucide:plus" class="size-4 shrink-0 text-slate-400 transition-transform duration-300" :class="open === index && 'rotate-45 text-slate-900'" />
        </button>
        <div class="ui-collapse" :class="open === index && 'is-open'">
          <div>
            <p class="pr-8 pb-5 text-sm leading-relaxed text-slate-500">{{ item.a }}</p>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
