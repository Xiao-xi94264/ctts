<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowRight } from 'lucide-vue-next'
import { useUserStore } from '@/stores/user'

const userStore = useUserStore()

/**
 * 按角色给快捷入口。
 * 这里刻意不重复侧边栏的全量菜单：工作台只放「这个人现在最该做的事」。
 */
const shortcuts = computed(() => {
  if (userStore.isStudent) {
    return [
      { to: '/projects', label: '我参与的项目', desc: '查看项目与任务安排' },
      { to: '/submissions', label: '我的提交', desc: '回看已交作业与评审结果' },
    ]
  }
  if (userStore.isTeacher) {
    return [
      { to: '/projects', label: '我的项目', desc: '建项目、下发任务、管理成员' },
      { to: '/reviews', label: '待评审', desc: '处理学生提交' },
      { to: '/stats', label: '统计看板', desc: '提交率与平均分' },
    ]
  }
  return [
    { to: '/users', label: '用户管理', desc: '新增账号、启用/禁用' },
    { to: '/stats', label: '统计看板', desc: '全局提交情况' },
  ]
})

const loginHint = computed(() => {
  if (userStore.isAdmin) return '你有全部视图权限，可以管理账号并查看统计。'
  if (userStore.isTeacher) return '你可以创建项目、下发任务、评审学生提交。'
  return '你可以查看自己参与的项目、提交作业、回看评审结果。'
})
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <section class="rounded-lg border bg-card p-6 text-card-foreground">
      <h2 class="text-lg font-semibold">
        你好，{{ userStore.realName }}
        <span class="ml-2 text-sm font-normal text-muted-foreground">
          {{ userStore.roleLabel }}
        </span>
      </h2>
      <p class="mt-2 text-sm text-muted-foreground">{{ loginHint }}</p>
    </section>

    <section class="space-y-3">
      <h3 class="text-sm font-medium text-muted-foreground">快捷入口</h3>
      <div class="grid gap-3 sm:grid-cols-2">
        <RouterLink
          v-for="item in shortcuts"
          :key="item.to"
          :to="item.to"
          class="group flex items-center justify-between rounded-lg border bg-card px-4 py-3 text-card-foreground transition-colors hover:border-ring/40 hover:bg-accent"
        >
          <span class="min-w-0">
            <span class="block text-sm font-medium">{{ item.label }}</span>
            <span class="mt-0.5 block truncate text-xs text-muted-foreground">{{ item.desc }}</span>
          </span>
          <ArrowRight
            class="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
          />
        </RouterLink>
      </div>
    </section>

    <section class="rounded-lg border border-dashed bg-card p-5 text-sm text-muted-foreground">
      <p class="font-medium text-foreground">关于本系统</p>
      <p class="mt-1">
        CTTS 贯穿用户 → 项目 → 任务 → 提交 → 评审 → 统计的完整业务链：
        教师建项目、下发任务并评审；学生提交作业、回看评审结果；管理员管理账号。
        所有数据存于 MySQL，权限由 JWT + 角色拦截器控制。
      </p>
    </section>
  </div>
</template>
