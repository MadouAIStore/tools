<script setup lang="ts">
// 多行输入：高度随内容增长（minRows 到 maxRows 之间，超出后在框内滚动），可显示字数
defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    placeholder?: string
    minRows?: number
    maxRows?: number
    maxlength?: number
    showCount?: boolean
    disabled?: boolean
    invalid?: boolean
    mono?: boolean
  }>(),
  { placeholder: '', minRows: 3, maxRows: 12, maxlength: undefined },
)
const model = defineModel<string>({ default: '' })
const area = ref<HTMLTextAreaElement | null>(null)

function resize() {
  const el = area.value
  if (!el) return
  const style = getComputedStyle(el)
  const line = Number.parseFloat(style.lineHeight) || 20
  const padding = Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom)
  el.style.height = 'auto'
  const height = Math.min(Math.max(el.scrollHeight, line * props.minRows + padding), line * props.maxRows + padding)
  el.style.height = `${height}px`
  el.style.overflowY = el.scrollHeight > height ? 'auto' : 'hidden'
}

watch(model, () => nextTick(resize))
onMounted(resize)

defineExpose({ focus: (options?: FocusOptions) => area.value?.focus(options) })
</script>

<template>
  <div
    class="ui-field relative w-full rounded-xl bg-panel ring-1 ring-slate-200 ring-inset"
    :class="[invalid ? 'is-invalid' : '', disabled ? 'bg-slate-50 opacity-70' : 'hover:ring-slate-300', $attrs.class]"
  >
    <textarea
      ref="area"
      v-model="model"
      v-bind="{ ...$attrs, class: undefined }"
      :placeholder="placeholder"
      :maxlength="maxlength"
      :disabled="disabled"
      :rows="minRows"
      class="block w-full resize-none bg-transparent px-3.5 py-2.5 text-base leading-relaxed sm:text-sm text-slate-800 outline-none placeholder:text-slate-400"
      :class="[mono && 'font-mono', showCount && 'pb-6']"
      style="transition: height 0.2s var(--ease-out-expo)"
    />
    <span v-if="showCount" class="pointer-events-none absolute right-3 bottom-2 text-xs text-slate-400 tabular-nums">
      {{ model.length }}<template v-if="maxlength">/{{ maxlength }}</template>
    </span>
  </div>
</template>
