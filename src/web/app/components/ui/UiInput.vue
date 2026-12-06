<script setup lang="ts">
// 输入框：前置图标、清除、密码显示切换、字数统计；其余属性（autocomplete、inputmode、maxlength…）透传给 input
defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    type?: 'text' | 'password' | 'email' | 'tel' | 'search' | 'url'
    placeholder?: string
    icon?: string
    size?: 'sm' | 'md' | 'lg'
    clearable?: boolean
    disabled?: boolean
    readonly?: boolean
    invalid?: boolean
    maxlength?: number
    showCount?: boolean
    mono?: boolean
  }>(),
  { type: 'text', placeholder: '', icon: '', size: 'md', maxlength: undefined },
)
const [model, modifiers] = defineModel<string, 'trim'>({
  default: '',
  set: value => (modifiers.trim ? value.trim() : value),
})
const emit = defineEmits<{ enter: [] }>()
const { t } = useI18n()

const input = ref<HTMLInputElement | null>(null)
const revealed = ref(false)
const inputType = computed(() => (props.type === 'password' && revealed.value ? 'text' : props.type))

/** 手机上字号不小于 16px：iOS Safari 聚焦字号更小的输入框时会把整页放大、失焦后不缩回 */
const HEIGHT = { sm: 'h-9 text-base sm:text-sm', md: 'h-11 text-base sm:h-10 sm:text-sm', lg: 'h-13 text-base' }
const PAD = { sm: 'px-3', md: 'px-3.5', lg: 'px-4' }

function clear() {
  model.value = ''
  input.value?.focus()
}

defineExpose({ focus: () => input.value?.focus(), blur: () => input.value?.blur() })
</script>

<template>
  <div
    class="ui-field group/input relative flex w-full items-center gap-2 rounded-xl bg-panel ring-1 ring-slate-200 ring-inset"
    :class="[
      HEIGHT[size],
      PAD[size],
      invalid ? 'is-invalid' : '',
      disabled ? 'cursor-not-allowed bg-slate-50 opacity-70' : 'hover:ring-slate-300',
      $attrs.class,
    ]"
    @click="input?.focus()"
  >
    <slot name="prefix">
      <Icon
        v-if="icon"
        :name="icon"
        class="size-4 shrink-0 text-slate-400 transition-colors duration-200 group-focus-within/input:text-brand-500"
      />
    </slot>
    <input
      ref="input"
      v-model="model"
      v-bind="{ ...$attrs, class: undefined }"
      :type="inputType"
      :placeholder="placeholder"
      :disabled="disabled"
      :readonly="readonly"
      :maxlength="maxlength"
      :aria-invalid="invalid || undefined"
      class="h-full min-w-0 flex-1 bg-transparent text-slate-800 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
      :class="mono && 'font-mono'"
      @keydown.enter="emit('enter')"
    />
    <Transition name="ui-pop">
      <button
        v-if="clearable && model && !disabled && !readonly"
        type="button"
        tabindex="-1"
        class="flex size-5 shrink-0 items-center justify-center rounded-full bg-slate-200/80 text-slate-500 transition hover:bg-slate-300 hover:text-slate-700"
        :aria-label="t('common.clear')"
        @click.stop="clear"
      >
        <Icon name="lucide:x" class="size-3" />
      </button>
    </Transition>
    <button
      v-if="type === 'password'"
      type="button"
      tabindex="-1"
      class="-mr-1 flex size-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
      :aria-label="revealed ? t('common.hidePassword') : t('common.showPassword')"
      @click.stop="revealed = !revealed"
    >
      <Transition name="ui-swap" mode="out-in">
        <Icon :key="String(revealed)" :name="revealed ? 'lucide:eye-off' : 'lucide:eye'" class="size-4" />
      </Transition>
    </button>
    <span v-if="showCount && maxlength" class="shrink-0 text-xs text-slate-400 tabular-nums">{{ model.length }}/{{ maxlength }}</span>
    <slot name="suffix" />
  </div>
</template>
