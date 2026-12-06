<script setup lang="ts">
// 表单项：标题、必填星号、右侧的附加内容（#extra）、说明与错误（错误出现时滑入）
withDefaults(defineProps<{ label?: string; hint?: string; error?: string; required?: boolean }>(), {
  label: '',
  hint: '',
  error: '',
})
</script>

<template>
  <div>
    <div v-if="label || $slots.extra" class="mb-1.5 flex items-center justify-between gap-2">
      <span class="text-sm font-medium text-slate-700">
        {{ label }}<span v-if="required" class="ml-0.5 text-rose-500">*</span>
      </span>
      <slot name="extra" />
    </div>
    <slot />
    <Transition name="ui-msg" mode="out-in">
      <p v-if="error" key="error" class="mt-1.5 flex items-center gap-1 text-xs text-rose-500">
        <Icon name="lucide:circle-alert" class="size-3.5" />{{ error }}
      </p>
      <p v-else-if="hint" key="hint" class="hint">{{ hint }}</p>
    </Transition>
  </div>
</template>
