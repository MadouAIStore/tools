export interface Toast {
  id: number
  type: 'success' | 'error' | 'info'
  message: string
}

let seed = 0

/** 轻提示：App 中的 <AppToaster /> 显示 */
export function useToast() {
  const toasts = useState<Toast[]>('toasts', () => [])

  function show(type: Toast['type'], message: string, duration = 2600) {
    const id = ++seed
    toasts.value = [...toasts.value, { id, type, message }]
    if (import.meta.client) setTimeout(() => dismiss(id), duration)
  }

  function dismiss(id: number) {
    toasts.value = toasts.value.filter(item => item.id !== id)
  }

  return {
    toasts,
    dismiss,
    success: (message: string) => show('success', message),
    error: (message: string) => show('error', message, 3600),
    info: (message: string) => show('info', message),
  }
}
