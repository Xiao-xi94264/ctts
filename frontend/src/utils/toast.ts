type ToastKind = 'success' | 'error' | 'info'

let container: HTMLDivElement | null = null

function ensureContainer(): HTMLDivElement {
  if (container && document.body.contains(container)) {
    return container
  }
  container = document.createElement('div')
  container.className = 'fixed right-4 top-4 z-[9999] flex flex-col gap-2'
  container.setAttribute('role', 'status')
  container.setAttribute('aria-live', 'polite')
  document.body.appendChild(container)
  return container
}

const TONE: Record<ToastKind, string> = {
  success: 'border-emerald-700 bg-emerald-600 text-white',
  error: 'border-red-700 bg-red-600 text-white',
  info: 'border-border bg-card text-card-foreground',
}

/**
 * 极简 toast：不引任何依赖，30 行够用。
 * P5 若要换成 shadcn 的 Sonner，只需替换本文件的实现，调用处不用动。
 */
export function toast(message: string, kind: ToastKind = 'info', duration = 2600): void {
  const host = ensureContainer()
  const el = document.createElement('div')
  el.className = `pointer-events-auto max-w-sm rounded-md border px-4 py-2 text-sm shadow-lg transition-all duration-200 ${TONE[kind]}`
  el.textContent = message
  host.appendChild(el)

  window.setTimeout(() => {
    el.classList.add('translate-y-[-4px]', 'opacity-0')
    window.setTimeout(() => el.remove(), 200)
  }, duration)
}

export function toastError(message: string): void {
  toast(message, 'error')
}

export function toastSuccess(message: string): void {
  toast(message, 'success')
}
