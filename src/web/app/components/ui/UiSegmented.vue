<script setup lang="ts" generic="T extends string | number">
// 分段选择：选中的背景块滑到新位置；放不下时横向滚动，选中项自动滚进视野
import type { SelectOption } from '~/utils/ui'

const props = withDefaults(defineProps<{ options: SelectOption<T>[]; size?: 'sm' | 'md'; variant?: 'pill' | 'soft' }>(), {
  size: 'md',
  variant: 'soft',
})
const model = defineModel<T>({ required: true })

const track = ref<HTMLElement | null>(null)
const indicator = ref<{ left: number; width: number } | null>(null)
const animate = ref(false)

function measure() {
  const el = track.value?.querySelector<HTMLElement>('[data-active="true"]')
  if (!el) {
    indicator.value = null
    return
  }
  indicator.value = { left: el.offsetLeft, width: el.offsetWidth }
  const scroller = track.value!
  const target = el.offsetLeft - (scroller.clientWidth - el.offsetWidth) / 2
  scroller.scrollTo({ left: target, behavior: animate.value ? 'smooth' : 'auto' })
}

// 选项的文字、角标数字变了（如数量加载出来）各项宽度会变：也重新量
watch([model, () => props.options.map(option => `${option.label}:${option.count ?? ''}`).join('|')], () => nextTick(measure))
onMounted(() => {
  measure()
  // 第一次定位不要动画，之后切换才滑动
  setTimeout(() => (animate.value = true), 50)
  const observer = new ResizeObserver(() => measure())
  if (track.value) observer.observe(track.value)
  onBeforeUnmount(() => observer.disconnect())
})
</script>

<template>
  <div
    ref="track"
    class="no-scrollbar relative flex max-w-full overflow-x-auto"
    :class="variant === 'soft' ? 'gap-1 rounded-2xl bg-slate-900/[0.04] p-1 ring-1 ring-slate-900/[0.06] ring-inset' : 'gap-2'"
    role="tablist"
  >
    <span
      v-if="indicator"
      class="pointer-events-none absolute"
      :class="[
        variant === 'soft' ? 'seg-thumb inset-y-1 rounded-xl' : 'inset-y-0 rounded-full bg-slate-900',
        animate && 'ui-seg-slide',
      ]"
      :style="{ left: `${indicator.left}px`, width: `${indicator.width}px` }"
    />
    <button
      v-for="option in options"
      :key="String(option.value)"
      type="button"
      role="tab"
      :aria-selected="option.value === model"
      :data-active="option.value === model"
      class="relative z-10 flex shrink-0 items-center gap-1.5 font-medium whitespace-nowrap transition-colors duration-300"
      :class="[
        size === 'sm' ? 'h-8 px-3 text-xs' : 'h-9 px-4 text-sm',
        variant === 'soft' ? 'rounded-xl' : 'rounded-full ring-1 ring-slate-200 ring-inset',
        option.value === model
          ? variant === 'soft' ? 'text-slate-900' : 'text-slate-50 ring-transparent'
          : variant === 'soft' ? 'text-slate-500 hover:text-slate-800' : 'bg-panel text-slate-600 hover:text-slate-900',
      ]"
      @click="model = option.value"
    >
      <Icon v-if="option.icon" :name="option.icon" class="size-4" />
      {{ option.label }}
      <span
        v-if="option.count !== undefined"
        class="rounded-full px-1.5 text-[11px] leading-4 tabular-nums transition-colors"
        :class="option.value === model ? (variant === 'soft' ? 'bg-brand-100 text-brand-700' : 'bg-slate-50/20') : 'bg-slate-200/70 text-slate-500'"
      >
        {{ option.count }}
      </span>
    </button>
  </div>
</template>

<style scoped>
/* 选中块：比槽亮一层的实底，带一点影子（分段控件的那种“浮起来的一格”） */
.seg-thumb {
  background: var(--card-bg);
  box-shadow:
    0 0 0 0.5px rgb(0 0 0 / 0.06),
    0 1px 3px rgb(0 0 0 / 0.12);
}
:root[data-appearance='dark'] .seg-thumb {
  background: rgb(255 255 255 / 0.13);
  box-shadow: none;
}
.ui-seg-slide {
  transition:
    left 0.45s var(--ease-out-expo),
    width 0.45s var(--ease-out-expo);
}
</style>
