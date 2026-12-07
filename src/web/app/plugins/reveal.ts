import type { Directive } from 'vue'

const reveal: Directive<HTMLElement, number | string | undefined> = {
  getSSRProps(binding) {
    const delay = Number(binding.value ?? 0)
    return Number.isFinite(delay) && delay > 0 ? { style: { '--reveal-delay': `${delay}ms` } } : {}
  },
  mounted(element, binding) {
    const delay = Number(binding.value ?? 0)
    if (Number.isFinite(delay) && delay > 0) element.style.setProperty('--reveal-delay', `${delay}ms`)
    element.classList.add('reveal-item')
  },
}

export default defineNuxtPlugin(({ vueApp }) => {
  vueApp.directive('reveal', reveal)
})
