<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { LogOut, PanelLeft } from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'
import { useUserStore } from '@/stores/user'
import { useProjectStore } from '@/stores/project'
import { useTaskStore } from '@/stores/task'
import { toast } from '@/utils/toast'

const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const userStore = useUserStore()
const projectStore = useProjectStore()
const taskStore = useTaskStore()

/** 角色徽标配色：一眼能认出当前身份，答辩演示时省一句解释 */
const badgeClass = computed(() => {
  if (userStore.isAdmin) return 'bg-amber-100 text-amber-800'
  if (userStore.isTeacher) return 'bg-violet-100 text-violet-800'
  return 'bg-sky-100 text-sky-800'
})

function handleLogout(): void {
  userStore.logout()
  // 业务缓存跟着走：否则下一个账号登录会先看到上一个人的项目/任务
  projectStore.reset()
  taskStore.reset()
  toast('已退出登录', 'info')
  router.replace('/login')
}
</script>

<template>
  <header class="flex h-14 shrink-0 items-center justify-between border-b bg-background px-4">
    <div class="flex min-w-0 items-center gap-3">
      <button
        type="button"
        class="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
        :aria-label="appStore.sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'"
        @click="appStore.toggleSidebar()"
      >
        <PanelLeft class="size-4" />
      </button>
      <h1 class="truncate text-sm font-medium">{{ route.meta.title ?? '' }}</h1>
    </div>

    <div class="flex shrink-0 items-center gap-3">
      <div class="flex items-center gap-2">
        <span class="text-sm text-muted-foreground">{{ userStore.realName }}</span>
        <span class="rounded px-1.5 py-0.5 text-xs font-medium" :class="badgeClass">
          {{ userStore.roleLabel }}
        </span>
      </div>
      <button
        type="button"
        class="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
        title="退出登录"
        @click="handleLogout"
      >
        <LogOut class="size-3.5" />
        退出
      </button>
    </div>
  </header>
</template>
