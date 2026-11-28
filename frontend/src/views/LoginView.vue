<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Loader2, LockKeyhole, UserRound } from 'lucide-vue-next'
import { useUserStore } from '@/stores/user'
import { roleName } from '@/utils/format'
import { FLASH_KEY } from '@/utils/request'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const username = ref('')
const password = ref('')
const loading = ref(false)
const error = ref('')
/** 被踢下线的具体原因（token 过期 / 账号被禁用 / 权限变更） */
const flash = ref('')

/** 课程演示用：三个角色各一个账号，密码都是 123456 */
const demoAccounts = [
  { username: 'zhaoliu', role: 1 },
  { username: 'teacher_wang', role: 2 },
  { username: 'admin', role: 3 },
]

onMounted(() => {
  const reason = sessionStorage.getItem(FLASH_KEY)
  if (reason) {
    flash.value = reason
    sessionStorage.removeItem(FLASH_KEY)
  }
})

function fill(name: string): void {
  username.value = name
  password.value = '123456'
  error.value = ''
}

async function handleSubmit(): Promise<void> {
  if (loading.value) return
  error.value = ''
  flash.value = ''

  if (!username.value.trim() || !password.value) {
    error.value = '请输入用户名和密码'
    return
  }

  loading.value = true
  try {
    await userStore.login({ username: username.value.trim(), password: password.value })
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
    await router.replace(redirect)
  } catch (e) {
    // 后端登录失败统一是 401「用户名或密码错误」，直接展示，不自己编文案
    error.value = e instanceof Error ? e.message : '登录失败，请稍后重试'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-muted/40 px-4">
    <div class="w-full max-w-sm">
      <!-- 品牌 -->
      <div class="mb-6 text-center">
        <h1 class="text-2xl font-semibold tracking-tight">CTTS</h1>
        <p class="mt-1 text-sm text-muted-foreground">校园实训任务管理系统</p>
      </div>

      <div class="rounded-lg border bg-card p-6 text-card-foreground shadow-sm">
        <!-- 被踢下线的原因优先于表单错误显示 -->
        <p
          v-if="flash"
          class="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          {{ flash }}
        </p>

        <form class="space-y-4" @submit.prevent="handleSubmit">
          <div class="space-y-1.5">
            <label for="username" class="text-xs font-medium text-muted-foreground">用户名</label>
            <div class="relative">
              <UserRound
                class="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                id="username"
                v-model="username"
                type="text"
                autocomplete="username"
                placeholder="请输入用户名"
                class="w-full rounded-md border border-input bg-background py-2 pl-9 pr-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/20"
              />
            </div>
          </div>

          <div class="space-y-1.5">
            <label for="password" class="text-xs font-medium text-muted-foreground">密码</label>
            <div class="relative">
              <LockKeyhole
                class="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                id="password"
                v-model="password"
                type="password"
                autocomplete="current-password"
                placeholder="请输入密码"
                class="w-full rounded-md border border-input bg-background py-2 pl-9 pr-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/20"
              />
            </div>
          </div>

          <p v-if="error" class="text-xs text-red-600">{{ error }}</p>

          <button
            type="submit"
            :disabled="loading"
            class="flex w-full items-center justify-center gap-2 rounded-md bg-primary py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Loader2 v-if="loading" class="size-4 animate-spin" />
            {{ loading ? '登录中…' : '登录' }}
          </button>
        </form>

        <div class="mt-5 border-t pt-4">
          <p class="mb-2 text-xs text-muted-foreground">课程演示账号（密码均为 123456）</p>
          <div class="grid grid-cols-3 gap-2">
            <button
              v-for="account in demoAccounts"
              :key="account.username"
              type="button"
              class="rounded-md border px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              @click="fill(account.username)"
            >
              {{ roleName(account.role) }}
            </button>
          </div>
        </div>
      </div>

      <p class="mt-4 text-center text-xs text-muted-foreground">
        后端：<span class="font-mono">localhost:8080/api</span>
      </p>
    </div>
  </div>
</template>
