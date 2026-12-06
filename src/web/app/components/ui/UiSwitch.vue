<script setup lang="ts">
// 开关：滑块带回弹，按下时拉长一点；默认插槽为右侧的文字
const props = withDefaults(defineProps<{ disabled?: boolean; loading?: boolean; size?: 'sm' | 'md' }>(), { size: 'md' })
const model = defineModel<boolean>({ default: false })
const emit = defineEmits<{ change: [boolean] }>()

function toggle() {
  if (props.disabled || props.loading) return
  model.value = !model.value
  emit('change', model.value)
}
</script>

<template>
  <label class="inline-flex cursor-pointer items-center gap-2.5 select-none" :class="(disabled || loading) && 'cursor-not-allowed opacity-60'">
    <button
      type="button"
      role="switch"
      :aria-checked="model"
      :disabled="disabled"
      class="ui-switch relative shrink-0 rounded-full"
      :class="[size === 'sm' ? 'h-5 w-9' : 'h-6 w-11', model ? 'is-on' : '']"
      @click="toggle"
    >
      <span class="ui-switch-knob absolute top-0.5 left-0.5 flex items-center justify-center rounded-full bg-white" :class="size === 'sm' ? 'size-4' : 'size-5'">
        <Icon v-if="loading" name="lucide:loader-circle" class="size-3 animate-spin text-slate-400" />
      </span>
    </button>
    <span v-if="$slots.default" class="text-sm whitespace-nowrap text-slate-700"><slot /></span>
  </label>
</template>

<style scoped>
/* 关：一道浅槽。开：品牌色。滑块是白的，带一点影子 */
.ui-switch {
  background: var(--color-slate-300);
  transition: background-color 0.3s var(--ease-out-expo);
  --travel: 1.25rem;
}
.ui-switch.h-5 {
  --travel: 1rem;
}
.ui-switch.is-on {
  background: var(--primary);
}
.ui-switch-knob {
  box-shadow:
    0 1px 2px rgb(0 0 0 / 0.25),
    0 2px 6px rgb(0 0 0 / 0.15);
  transition:
    transform 0.4s var(--ease-spring),
    width 0.25s var(--ease-out-expo);
}
.ui-switch.is-on .ui-switch-knob {
  transform: translateX(var(--travel));
}
/* 按住时滑块变宽（iOS 的手感），打开状态下向左长 */
.ui-switch:active:not(:disabled) .ui-switch-knob {
  width: 1.5rem;
}
.ui-switch.is-on:active:not(:disabled) .ui-switch-knob {
  transform: translateX(calc(var(--travel) - 0.25rem));
}
</style>
