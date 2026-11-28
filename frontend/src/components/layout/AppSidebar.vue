<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import type { Component } from 'vue'
import {
  BarChart3,
  ClipboardCheck,
  ClipboardList,
  FolderKanban,
  LayoutDashboard,
  Send,
  Users,
} from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'
import { useUserStore } from '@/stores/user'

interface NavItem {
  to: string
  label: string
  icon: Component
  /** 不写 = 任意登录角色可见 */
  roles?: number[]
}

/**
 * 菜单与路由 meta.roles 必须保持一致：
 * 菜单决定「看得见」，路由守卫决定「进得去」。
 * 只改一边会出现「菜单没有但手输 URL 能进」或「菜单有但点进去被弹回」。
 */
const ALL_ITEMS: NavItem[] = [
  { to: '/', label: '工作台', icon: LayoutDashboard },
  { to: '/projects', label: '项目管理', icon: FolderKanban },
  { to: '/tasks', label: '任务', icon: ClipboardList },
  { to: '/submissions', label: '我的提交', icon: Send, roles: [1] },
  { to: '/reviews', label: '评审', icon: ClipboardCheck, roles: [2] },
  { to: '/users', label: '用户管理', icon: Users, roles: [3] },
  { to: '/stats', label: '统计看板', icon: BarChart3, roles: [2, 3] },
]

const userStore = useUserStore()
const appStore = useAppStore()
const route = useRoute()

const items = computed(() =>
  ALL_ITEMS.filter((item) => !item.roles || item.roles.includes(userStore.role)),
)

/**
 * 自己算高亮，不用 RouterLink 的 exact-active-class。
 * 原因：/projects/2/tasks 这种子路径要归到「项目管理」，
 * /tasks/5 要归到「任务」，前缀匹配才符合层级直觉。
 */
function isActive(to: string): boolean {
  if (to === '/') return route.path === '/'
  return route.path === to || route.path.startsWith(`${to}/`)
}
</script>

<template>
  <aside
    class="flex shrink-0 flex-col border-r bg-background transition-all duration-200"
    :class="appStore.sidebarCollapsed ? 'w-16' : 'w-56'"
  >
    <div class="flex h-14 items-center gap-2 border-b px-3">
      <span class="text-base font-semibold tracking-tight">CTTS</span>
      <span
        v-if="!appStore.sidebarCollapsed"
        class="truncate text-xs text-muted-foreground"
      >
        校园实训任务管理
      </span>
    </div>

    <nav class="flex-1 space-y-1 overflow-y-auto p-2">
      <RouterLink
        v-for="item in items"
        :key="item.to"
        :to="item.to"
        :title="appStore.sidebarCollapsed ? item.label : undefined"
        class="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
        :class="[
          appStore.sidebarCollapsed ? 'justify-center px-2' : '',
          isActive(item.to) ? 'bg-accent font-medium text-accent-foreground' : '',
        ]"
      >
        <component :is="item.icon" class="size-4 shrink-0" />
        <span v-if="!appStore.sidebarCollapsed" class="truncate">{{ item.label }}</span>
      </RouterLink>
    </nav>

    <div
      v-if="!appStore.sidebarCollapsed"
      class="border-t px-4 py-3 text-xs text-muted-foreground"
    >
      {{ userStore.roleLabel }}视图 · v1.1
    </div>
  </aside>
</template>
