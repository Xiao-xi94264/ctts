<script setup lang="ts">
/**
 * P0 的验收页。
 * 它存在的唯一目的：一眼看出骨架的每一环是否都通了。
 * P1 会把它换成真实的「待办 / 待评审」概览。
 */
const backendBase = '/api'

const checklist = [
  { label: 'Vite 5 + Vue 3.5 + TypeScript', detail: '构建与类型检查' },
  { label: '别名 @ → src', detail: '本页所有 import 都走 @' },
  { label: 'Tailwind 3 + 主题 CSS 变量', detail: '你现在看到的颜色全部来自 --primary 等变量' },
  { label: 'Vue Router 4（history 模式）', detail: '刷新不 404（生产由 Nginx try_files 兜底）' },
  { label: 'Pinia', detail: '已注册，P1 开始有 store' },
  { label: 'lucide-vue-next', detail: '左侧图标即来自此库' },
]
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <section class="rounded-lg border bg-card p-6 text-card-foreground">
      <h2 class="text-lg font-semibold">前端骨架已就绪</h2>
      <p class="mt-2 text-sm text-muted-foreground">
        这是 P0 阶段，只有布局与路由，没有业务页面。后续按
        <span class="font-medium text-foreground">P1 认证 → P2 项目任务 → P3 提交评审 → P4 管理与统计 → P5 打磨</span>
        逐步填充。
      </p>
      <dl class="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div class="rounded-md bg-muted px-3 py-2">
          <dt class="text-xs text-muted-foreground">前端地址</dt>
          <dd class="mt-0.5 font-mono text-xs">http://localhost:5173</dd>
        </div>
        <div class="rounded-md bg-muted px-3 py-2">
          <dt class="text-xs text-muted-foreground">后端地址（经 Vite 代理）</dt>
          <dd class="mt-0.5 font-mono text-xs">{{ backendBase }} → http://localhost:8080{{ backendBase }}</dd>
        </div>
      </dl>
    </section>

    <section class="rounded-lg border bg-card p-6 text-card-foreground">
      <h3 class="text-sm font-semibold">骨架自检</h3>
      <ul class="mt-3 space-y-2">
        <li
          v-for="item in checklist"
          :key="item.label"
          class="flex items-start gap-3 rounded-md px-2 py-1.5 text-sm"
        >
          <span class="mt-1 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
          <span class="min-w-0">
            <span class="font-medium">{{ item.label }}</span>
            <span class="ml-2 text-xs text-muted-foreground">{{ item.detail }}</span>
          </span>
        </li>
      </ul>
    </section>
  </div>
</template>
