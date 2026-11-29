import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { toast } from '@/utils/toast'

/**
 * 扩展路由 meta 的类型。
 * 不写这段，`to.meta.title` 就是 unknown，每个地方都要 as 一次。
 */
declare module 'vue-router' {
  interface RouteMeta {
    /** 页面标题，Header 与 document.title 共用 */
    title?: string
    /** 需要登录。父路由统一设，子路由自动继承（vue-router 会合并 matched 的 meta） */
    requiresAuth?: boolean
    /**
     * 允许进入的角色：1 学生 / 2 教师 / 3 管理员。
     * 不写 = 任意已登录角色。用数组是因为统计看板要允许 [2, 3]。
     */
    roles?: number[]
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { title: '登录' },
  },
  {
    path: '/',
    component: () => import('@/components/layout/AppLayout.vue'),
    meta: { requiresAuth: true },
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
        component: () => import('@/views/ProjectListView.vue'),
        meta: { title: '项目管理' },
      },
      {
        // 某个项目下的任务列表
        path: 'projects/:projectId/tasks',
        name: 'project-tasks',
        component: () => import('@/views/TaskListView.vue'),
        meta: { title: '项目任务' },
      },
      {
        // 成员管理：成员数是提交率的分母，只给教师与管理员看（写操作再由页面判"是不是自己的项目"）
        path: 'projects/:projectId/members',
        name: 'project-members',
        component: () => import('@/views/ProjectMembersView.vue'),
        meta: { title: '成员管理', roles: [2, 3] },
      },
      {
        // 全局任务列表：与上一条共用组件，只是不带 projectId
        path: 'tasks',
        name: 'tasks',
        component: () => import('@/views/TaskListView.vue'),
        meta: { title: '任务' },
      },
      {
        path: 'tasks/:id',
        name: 'task-detail',
        component: () => import('@/views/TaskDetailView.vue'),
        meta: { title: '任务详情' },
      },
      {
        // 提交与改交共用一个页面：差别只在「我交过没有」，由页面自己判断
        path: 'tasks/:id/submit',
        name: 'task-submit',
        component: () => import('@/views/SubmitFormView.vue'),
        meta: { title: '提交成果', roles: [1] },
      },
      {
        path: 'submissions',
        name: 'submissions',
        component: () => import('@/views/MySubmissionsView.vue'),
        meta: { title: '我的提交', roles: [1] },
      },
      {
        path: 'reviews',
        name: 'reviews',
        component: () => import('@/views/ReviewWorkbenchView.vue'),
        meta: { title: '评审工作台', roles: [2] },
      },
      {
        // 学生也能看「自己提交收到的评审」，所以不是 [2]
        path: 'reviews/:id',
        name: 'review-detail',
        component: () => import('@/views/ReviewDetailView.vue'),
        meta: { title: '评审详情', roles: [1, 2] },
      },
      {
        path: 'users',
        name: 'users',
        component: () => import('@/views/UserManagementView.vue'),
        meta: { title: '用户管理', roles: [3] },
      },
      {
        path: 'stats',
        name: 'stats',
        component: () => import('@/views/StatsView.vue'),
        meta: { title: '统计看板', roles: [2, 3] },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/PlaceholderView.vue'),
    meta: { title: '页面不存在', requiresAuth: true },
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

router.beforeEach((to) => {
  const userStore = useUserStore()

  // 已登录还去登录页：直接回工作台，避免"登录成功后又停在登录页"
  if (to.name === 'login') {
    return userStore.isLogin ? { path: '/' } : true
  }

  // 未登录访问受保护页：记住原地址，登录后跳回去
  if (to.meta.requiresAuth && !userStore.isLogin) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }

  // 角色不符：先提示再回工作台。静默弹走会让用户以为"点了没反应"
  const roles = to.meta.roles
  if (roles && !roles.includes(userStore.role)) {
    toast(`当前角色（${userStore.roleLabel || '未登录'}）无权访问「${to.meta.title ?? '该页面'}」`, 'error')
    return { path: '/' }
  }

  return true
})

router.afterEach((to) => {
  const title = typeof to.meta.title === 'string' ? to.meta.title : ''
  document.title = title ? `${title} · CTTS` : 'CTTS'
})

export default router
