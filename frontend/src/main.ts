import { createApp } from 'vue'
import { createPinia } from 'pinia'
import type { Pinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { useUserStore } from './stores/user'
import { useProjectStore } from './stores/project'
import { useTaskStore } from './stores/task'
import { UNAUTHORIZED_EVENT } from './utils/request'
import { toast } from './utils/toast'
import './style.css'

const app = createApp(App)
const pinia = createPinia()

/**
 * 换账号时必须清掉业务缓存。
 * 只清 user 是不够的：projectStore 里还留着上一个人的项目列表，
 * 下一个学生登录后会先看到别人的数据，直到自己触发一次刷新。
 */
function clearBusinessCaches(target: Pinia): void {  useProjectStore(target).reset()
  useTaskStore(target).reset()
}

// 顺序有意义：先装 Pinia 再装 router，路由守卫里就能直接用 store
app.use(pinia)
app.use(router)

/**
 * 身份失效的统一收口。
 * request.ts 只负责「通知」（它不能 import store/router，否则成环），
 * 清理内存状态 + 跳转 + 提示 全部放在这里做。
 */
window.addEventListener(UNAUTHORIZED_EVENT, (event) => {
  const userStore = useUserStore(pinia)
  userStore.logout()
  clearBusinessCaches(pinia)

  const detail = event instanceof CustomEvent ? String(event.detail ?? '') : ''
  if (detail) {
    toast(detail, 'error')
  }

  if (router.currentRoute.value.name !== 'login') {
    void router.replace({ path: '/login' })
  }
})

app.mount('#app')

/**
 * 启动时用 token 换一次用户信息。
 * 为什么需要：token 可能是伪造的、过期的、或被管理员禁用/改角色后作废的，
 * 而 P1 的工作台不发任何请求，光靠"有没有 token"判断登录态，用户会停在
 * "看起来已登录但什么都加载不出来"的假象里。主动打一枪，401 立刻显形。
 * 失败不用在这里处理：拦截器已经统一清了 token 并跳转登录页。
 */
const userStore = useUserStore(pinia)
if (userStore.isLogin) {
  void userStore.fetchMe().catch(() => {
    /* 401 已由 request.ts 的拦截器接管 */
  })
}
