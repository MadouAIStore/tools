<script setup lang="ts">
import { copyText } from '~/utils/clipboard'
// label 不传为“复制”，传空字符串时只有图标
const props = withDefaults(defineProps<{ text: string; label?: string }>(), { label: undefined })
const toast = useToast()
const { t } = useI18n()

const copied = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

async function copy() {
  if (await copyText(props.text)) {
    copied.value = true
    toast.success(t('common.copied'))
    clearTimeout(timer)
    timer = setTimeout(() => (copied.value = false), 1600)
  } else {
    toast.error(t('common.copyFailed'))
  }
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <button
    type="button"
    class="btn btn-sm"
    :class="copied ? 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200' : 'btn-default'"
    @click="copy"
  >
    <Transition name="ui-swap" mode="out-in">
      <Icon :key="String(copied)" :name="copied ? 'lucide:check' : 'lucide:copy'" class="size-3.5" />
    </Transition>
    <span v-if="label !== ''">{{ copied ? t('common.copied') : (label ?? t('common.copy')) }}</span>
  </button>
</template>
