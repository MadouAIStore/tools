<script setup lang="ts">
// 工具页的“怎么用”：三步并排（手机上竖排），每个工具同一个样子
defineProps<{ title: string; steps: { title: string; text: string }[] }>()
</script>

<template>
  <section>
    <h2 class="text-2xl font-semibold tracking-tight text-slate-900">{{ title }}</h2>
    <ol class="mt-5 grid gap-x-8 gap-y-6" :class="steps.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'">
      <li v-for="(step, index) in steps" :key="index" class="min-w-0 border-t border-line pt-4">
        <div v-reveal="index * 70">
          <span class="font-mono text-xs text-slate-500 tabular-nums">0{{ index + 1 }}</span>
          <h3 class="mt-2 text-base font-medium text-slate-900">{{ step.title }}</h3>
          <p class="mt-1.5 text-sm leading-relaxed text-slate-500">{{ step.text }}</p>
        </div>
      </li>
    </ol>
  </section>
</template>
