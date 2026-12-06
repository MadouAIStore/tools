<script setup lang="ts">
const { toasts, dismiss } = useToast()
</script>

<template>
  <div class="toaster" aria-live="polite">
    <button v-for="toast in toasts" :key="toast.id" type="button" class="toast" :class="toast.type" @click="dismiss(toast.id)">
      {{ toast.message }}
    </button>
  </div>
</template>

<style scoped>
.toaster { position: fixed; right: 1rem; bottom: 1rem; z-index: 100; display: grid; gap: .5rem; max-width: min(24rem, calc(100vw - 2rem)); }
.toast { border: 1px solid #cbd5e1; border-radius: .75rem; padding: .7rem .9rem; background: #fff; color: #334155; box-shadow: 0 5px 18px rgb(15 23 42 / .12); text-align: left; cursor: pointer; }
.toast.success { border-color: #86efac; }
.toast.error { border-color: #fda4af; }
</style>
