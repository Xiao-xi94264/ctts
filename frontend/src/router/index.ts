import { createRouter, createWebHistory } from 'vue-router'

/**
 * 扩展路由 meta 的类型。
 * 不写这段，`to.meta.title` 就是 unknown，每个地方都要 as 一次。
 */
declare module 'vue-router' {
  interface RouteMeta {
    /** 页面标题，Header 与 document.title 共用 */
    title?: string
    /** 是否需要登录（P1 由守卫读取） */
    requiresAuth?: boolean
    /** 允许进入的角色：1 学生 / 2 教师 / 3 管理员（P1 由守卫读取） */
    roles?: number[]
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      component: () => import('@/components/layout/AppLayout.vue'),
      children: [
        {
          path: '',
          name: 'dashboard',
          component: () => import('@/views/DashboardView.vue'),
          meta: { title: '工作台' },
        },
        {
          path: 'projects',
          name: 'projects',
          component: () => import('@/views/PlaceholderView.vue'),
          meta: { title: '项目管理' },
        },
        {
          path: 'tasks',
          name: 'tasks',
          component: () => import('@/views/PlaceholderView.vue'),
          meta: { title: '任务' },
        },
        {
          path: 'submissions',
          name: 'submissions',
          component: () => import('@/views/PlaceholderView.vue'),
          meta: { title: '我的提交' },
        },
        {
          path: 'users',
          name: 'users',
          component: () => import('@/views/PlaceholderView.vue'),
          meta: { title: '用户管理' },
        },
        {
          path: 'stats',
          name: 'stats',
          component: () => import('@/views/PlaceholderView.vue'),
          meta: { title: '统计看板' },
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/PlaceholderView.vue'),
      meta: { title: '页面不存在' },
    },
  ],
})

router.afterEach((to) => {
  const title = typeof to.meta.title === 'string' ? to.meta.title : ''
  document.title = title ? `${title} · CTTS` : 'CTTS'
})

export default router
