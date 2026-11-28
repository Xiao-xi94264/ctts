import { ref } from 'vue'
import { defineStore } from 'pinia'

const UI_KEY = 'ctts-ui'

interface AppUi {
  sidebarCollapsed: boolean
  /** 分栏宽度（百分比）。评审工作台拖过一次，下次进来还是那个比例 */
  panelSizes: Record<string, number>
}

function readUi(): AppUi {
  const raw = localStorage.getItem(UI_KEY)
  const fallback: AppUi = { sidebarCollapsed: false, panelSizes: {} }
  if (!raw) return fallback
  try {
    const parsed = JSON.parse(raw) as Partial<AppUi>
    const sizes = parsed.panelSizes
    return {
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
      // 手改 localStorage 可能塞进非数字，逐个校验，坏值直接丢掉而不是让布局塌掉
      panelSizes:
        sizes && typeof sizes === 'object'
          ? Object.fromEntries(
              Object.entries(sizes).filter(
                ([, value]) => typeof value === 'number' && Number.isFinite(value),
              ),
            )
          : {},
    }
  } catch {
    localStorage.removeItem(UI_KEY)
    return fallback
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
  const panelSizes = ref<Record<string, number>>(initial.panelSizes)

  function persist(): void {
    const next: AppUi = {
      sidebarCollapsed: sidebarCollapsed.value,
      panelSizes: panelSizes.value,
    }
    localStorage.setItem(UI_KEY, JSON.stringify(next))
  }

  function toggleSidebar(): void {
    sidebarCollapsed.value = !sidebarCollapsed.value
    persist()
  }

  /** 滑块每动一次都会触发，但写 localStorage 是同步的，量很小，不必防抖 */
  function setPanelSize(key: string, percent: number): void {
    if (!Number.isFinite(percent) || percent <= 0) return
    panelSizes.value = { ...panelSizes.value, [key]: Math.round(percent * 10) / 10 }
    persist()
  }

  function panelSize(key: string, fallback: number): number {
    return panelSizes.value[key] ?? fallback
  }

  return { sidebarCollapsed, panelSizes, toggleSidebar, setPanelSize, panelSize }
})
