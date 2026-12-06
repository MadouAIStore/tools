<script setup lang="ts" generic="T extends string | number | boolean | null">
import type { SelectOption } from '~/utils/ui'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{
  options: SelectOption<T>[]
  placeholder?: string
  icon?: string
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
  invalid?: boolean
}>(), { placeholder: '', icon: '', size: 'md' })
const model = defineModel<T>({ required: true })
const { t } = useI18n()
const valueOf = (value: T) => String(value)
function update(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  const option = props.options.find(item => valueOf(item.value) === value)
  if (option) model.value = option.value
}
</script>

<template>
  <label class="ui-select" :class="[size, invalid && 'is-invalid', disabled && 'is-disabled']">
    <Icon v-if="icon" :name="icon" class="ui-select-icon" aria-hidden="true" />
    <select :value="valueOf(model)" :disabled="disabled" v-bind="$attrs" @change="update">
      <option v-if="placeholder" value="" disabled>{{ placeholder || t('common.pleaseSelect') }}</option>
      <option v-for="option in options" :key="String(option.value)" :value="valueOf(option.value)" :disabled="option.disabled">
        {{ option.label }}
      </option>
    </select>
  </label>
</template>

<style scoped>
.ui-select { display: flex; align-items: center; gap: .5rem; min-height: 2.5rem; padding: 0 .85rem; border: 1px solid #cbd5e1; border-radius: .75rem; background: #fff; }
.ui-select select { min-width: 0; flex: 1; border: 0; background: transparent; color: #334155; outline: 0; }
.ui-select-icon { color: #94a3b8; }
.ui-select.sm { min-height: 2.25rem; }
.ui-select.lg { min-height: 3.25rem; }
.ui-select.is-invalid { border-color: #f43f5e; }
.ui-select.is-disabled { opacity: .6; }
</style>
