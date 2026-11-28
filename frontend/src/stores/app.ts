import { ref } from 'vue'
import { defineStore } from 'pinia'

const UI_KEY = 'ctts-ui'

interface AppUi {
  sidebarCollapsed: boolean
}

function readUi(): AppUi {
  const raw = localStorage.getItem(UI_KEY)
  if (!raw) return { sidebarCollapsed: false }
  try {
    const parsed = JSON.parse(raw) as Partial<AppUi>
    return { sidebarCollapsed: Boolean(parsed.sidebarCollapsed) }
  } catch {
    localStorage.removeItem(UI_KEY)
    return { sidebarCollapsed: false }
  }
}

/**
 * 纯 UI 状态。
 * 判断标准：它不来自服务器、刷新后希望保持，就放这里；
 * 页面自己的表单输入、loading、error 留在组件里，不进 store。
 */
export const useAppStore = defineStore('app', () => {
  const initial = readUi()
  const sidebarCollapsed = ref(initial.sidebarCollapsed)

  function persist(): void {
    const next: AppUi = { sidebarCollapsed: sidebarCollapsed.value }
    localStorage.setItem(UI_KEY, JSON.stringify(next))
  }

  function toggleSidebar(): void {
    sidebarCollapsed.value = !sidebarCollapsed.value
    persist()
  }

  return { sidebarCollapsed, toggleSidebar }
})
