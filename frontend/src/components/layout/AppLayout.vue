<script setup lang="ts">
import { RouterLink, RouterView, useRoute } from 'vue-router'
import {
  BarChart3,
  ClipboardList,
  FolderKanban,
  LayoutDashboard,
  Send,
  Users,
} from 'lucide-vue-next'

/**
 * P0 只放菜单骨架，不做角色过滤。
 * P1 会按 userStore.role 过滤这份列表（学生看不到「用户管理」）。
 */
const navItems = [
  { to: '/', label: '工作台', icon: LayoutDashboard },
  { to: '/projects', label: '项目管理', icon: FolderKanban },
  { to: '/tasks', label: '任务', icon: ClipboardList },
  { to: '/submissions', label: '我的提交', icon: Send },
  { to: '/users', label: '用户管理', icon: Users },
  { to: '/stats', label: '统计看板', icon: BarChart3 },
]

const route = useRoute()
</script>

<template>
  <div class="flex min-h-screen bg-muted/40">
    <!-- 左：侧边栏 -->
    <aside class="flex w-56 shrink-0 flex-col border-r bg-background">
      <div class="flex h-14 items-center gap-2 border-b px-4">
        <span class="text-base font-semibold tracking-tight">CTTS</span>
        <span class="truncate text-xs text-muted-foreground">校园实训任务管理</span>
      </div>

      <nav class="flex-1 space-y-1 overflow-y-auto p-2">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
          exact-active-class="bg-accent font-medium text-accent-foreground"
        >
          <component :is="item.icon" class="size-4 shrink-0" />
          <span class="truncate">{{ item.label }}</span>
        </RouterLink>
      </nav>

      <div class="border-t px-4 py-3 text-xs text-muted-foreground">v0.1.0 · P0 骨架</div>
    </aside>

    <!-- 右：顶栏 + 内容区 -->
    <div class="flex min-w-0 flex-1 flex-col">
      <header class="flex h-14 items-center justify-between border-b bg-background px-6">
        <h1 class="text-sm font-medium">{{ route.meta.title ?? '' }}</h1>
        <span class="text-xs text-muted-foreground">未登录</span>
      </header>

      <main class="min-w-0 flex-1 overflow-auto p-6">
        <RouterView />
      </main>
    </div>
  </div>
</template>
