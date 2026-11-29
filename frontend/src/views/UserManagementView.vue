<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Pencil, Plus, RefreshCw, Trash2 } from 'lucide-vue-next'
import type { Role, User } from '@/api/types'
import { deleteUser, fetchUsers, updateUserStatus } from '@/api/user'
import { useUserStore } from '@/stores/user'
import { roleName, userStatusText } from '@/utils/format'
import { toastError, toastSuccess } from '@/utils/toast'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Dialog from '@/components/ui/Dialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import UserFormDialog from '@/components/business/UserFormDialog.vue'

const userStore = useUserStore()
/** 当前登录人：启停和删除都要避开自己，否则操作完立刻把自己的 token 作废 */
const me = computed(() => userStore.userInfo)

const users = ref<User[]>([])
const loading = ref(false)
const error = ref('')

const roleFilter = ref<'all' | Role>('all')

/**
 * 一次拉全量再前端筛选，而不是每次切 tab 都请求一次。
 * 理由与项目列表一致：用户数是一个学校的量级，几 KB；接口本身也支持 ?role=，
 * 但切 tab 重新请求会让"各角色有多少人"这个数字拿不到。
 */
const filtered = computed(() =>
  roleFilter.value === 'all'
    ? users.value
    : users.value.filter((user) => user.role === roleFilter.value),
)

const counts = computed(() => ({
  all: users.value.length,
  student: users.value.filter((user) => user.role === 1).length,
  teacher: users.value.filter((user) => user.role === 2).length,
  admin: users.value.filter((user) => user.role === 3).length,
}))

const TABS: { key: 'all' | Role; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 1, label: '学生' },
  { key: 2, label: '教师' },
  { key: 3, label: '管理员' },
]

function tabCount(key: 'all' | Role): number {
  if (key === 'all') return counts.value.all
  if (key === 1) return counts.value.student
  if (key === 2) return counts.value.teacher
  return counts.value.admin
}

async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    users.value = await fetchUsers()
  } catch (e) {
    error.value = e instanceof Error ? e.message : '用户列表加载失败'
  } finally {
    loading.value = false
  }
}

function replace(updated: User): void {
  const index = users.value.findIndex((user) => user.id === updated.id)
  if (index >= 0) users.value[index] = updated
}

/* ------------------------------ 新建 / 编辑 ------------------------------ */

const formOpen = ref(false)
const editing = ref<User | null>(null)

function openCreate(): void {
  editing.value = null
  formOpen.value = true
}

function openEdit(user: User): void {
  editing.value = user
  formOpen.value = true
}

function onSaved(saved: User): void {
  // 新建的人不在列表里，编辑的人在列表里——统一走一次 replace/insert
  const index = users.value.findIndex((user) => user.id === saved.id)
  if (index >= 0) users.value[index] = saved
  else users.value = [saved, ...users.value]
}

/* ------------------------------ 启停 ------------------------------ */

const togglingId = ref<number | null>(null)

async function toggleStatus(user: User): Promise<void> {
  if (togglingId.value !== null) return
  togglingId.value = user.id
  try {
    const next = await updateUserStatus(user.id, user.status === 1 ? 0 : 1)
    replace(next)
    toastSuccess(next.status === 1 ? `${next.username} 已启用` : `${next.username} 已禁用，其旧 token 立即失效`)
  } catch (e) {
    // 后端原文：不能修改当前登录账号的启停状态 / 用户不存在
    toastError(e instanceof Error ? e.message : '操作失败')
  } finally {
    togglingId.value = null
  }
}

/* ------------------------------ 删除 ------------------------------ */

const deleteTarget = ref<User | null>(null)
const deleting = ref(false)
const deleteError = ref('')

function askDelete(user: User): void {
  deleteTarget.value = user
  deleteError.value = ''
}

function closeDelete(): void {
  if (deleting.value) return
  deleteTarget.value = null
  deleteError.value = ''
}

async function confirmDelete(): Promise<void> {
  if (!deleteTarget.value) return
  deleting.value = true
  deleteError.value = ''
  try {
    await deleteUser(deleteTarget.value.id)
    users.value = users.value.filter((user) => user.id !== deleteTarget.value?.id)
    toastSuccess('用户已删除')
    deleteTarget.value = null
  } catch (e) {
    deleteError.value = e instanceof Error ? e.message : '删除失败'
  } finally {
    deleting.value = false
  }
}

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-5">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold tracking-tight">用户管理</h1>
        <p class="mt-1 text-xs text-muted-foreground">
          共 {{ users.length }} 个账号 · 删除是逻辑删除（deleted = 该行 id），记录仍在库里，同名可重新注册
        </p>
      </div>
      <div class="flex items-center gap-2">
        <Button variant="outline" size="sm" :disabled="loading" @click="load">
          <RefreshCw class="size-3.5" :class="loading ? 'animate-spin' : ''" />
          刷新
        </Button>
        <Button size="sm" @click="openCreate">
          <Plus class="size-4" />
          新建用户
        </Button>
      </div>
    </header>

    <!-- 角色筛选：计数在前端算，切 tab 不重新请求 -->
    <div class="flex flex-wrap gap-1 rounded-md border p-0.5 text-xs">
      <button
        v-for="tab in TABS"
        :key="tab.key"
        type="button"
        class="rounded px-2.5 py-1 transition-colors"
        :class="roleFilter === tab.key ? 'bg-accent font-medium' : 'text-muted-foreground'"
        @click="roleFilter = tab.key"
      >
        {{ tab.label }}
        <span class="tabular-nums text-muted-foreground">{{ tabCount(tab.key) }}</span>
      </button>
    </div>

    <!-- 四态：加载 -->
    <div v-if="loading" class="space-y-2">
      <Skeleton v-for="i in 6" :key="i" class="h-10" />
    </div>

    <!-- 四态：出错 -->
    <div v-else-if="error" class="rounded-lg border border-destructive/30 bg-destructive/5 p-5">
      <p class="text-sm font-medium text-destructive">用户列表加载失败</p>
      <p class="mt-1 text-xs text-muted-foreground">{{ error }}</p>
      <Button variant="outline" size="sm" class="mt-3" @click="load">重试</Button>
    </div>

    <!-- 四态：空 -->
    <EmptyState
      v-else-if="filtered.length === 0"
      :title="roleFilter === 'all' ? '还没有用户' : `没有${roleName(roleFilter)}账号`"
      :description="roleFilter === 'all' ? '新建第一个账号，或先确认数据库是否已初始化' : '换个角色标签看看'"
    >
      <Button v-if="roleFilter === 'all'" size="sm" @click="openCreate">
        <Plus class="size-4" />
        新建用户
      </Button>
    </EmptyState>

    <!-- 四态：数据 -->
    <div v-else class="overflow-x-auto rounded-lg border bg-card">
      <table class="w-full text-sm">
        <thead class="border-b bg-muted/50 text-xs text-muted-foreground">
          <tr>
            <th class="px-3 py-2.5 text-left font-medium">ID</th>
            <th class="px-3 py-2.5 text-left font-medium">用户名</th>
            <th class="px-3 py-2.5 text-left font-medium">姓名</th>
            <th class="px-3 py-2.5 text-left font-medium">角色</th>
            <th class="px-3 py-2.5 text-left font-medium">状态</th>
            <th class="px-3 py-2.5 text-left font-medium">联系方式</th>
            <th class="px-3 py-2.5 text-left font-medium">创建时间</th>
            <th class="px-3 py-2.5 text-right font-medium">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="user in filtered"
            :key="user.id"
            class="border-b last:border-0"
            :class="user.status === 0 ? 'bg-muted/20' : ''"
          >
            <td class="px-3 py-2.5 font-mono text-xs text-muted-foreground">{{ user.id }}</td>
            <td class="px-3 py-2.5">
              <span class="font-medium">{{ user.username }}</span>
              <Badge v-if="user.id === me?.id" variant="outline" class="ml-1.5">当前登录</Badge>
            </td>
            <td class="px-3 py-2.5 text-xs">{{ user.realName || '—' }}</td>
            <td class="px-3 py-2.5">
              <Badge :variant="user.role === 3 ? 'default' : user.role === 2 ? 'secondary' : 'outline'">
                {{ roleName(user.role) }}
              </Badge>
            </td>
            <td class="px-3 py-2.5">
              <Badge :variant="user.status === 1 ? 'success' : 'muted'">
                {{ userStatusText(user.status) }}
              </Badge>
            </td>
            <td class="px-3 py-2.5 text-xs text-muted-foreground">
              <span v-if="user.phone || user.email">
                {{ user.phone || '—' }}<br />
                {{ user.email || '—' }}
              </span>
              <span v-else>—</span>
            </td>
            <td class="whitespace-nowrap px-3 py-2.5 text-xs text-muted-foreground">
              {{ user.createTime }}
            </td>
            <td class="px-3 py-2.5">
              <div class="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  class="h-7 px-2 text-xs"
                  :disabled="user.id === me?.id || togglingId === user.id"
                  :title="user.id === me?.id ? '不能启停当前登录账号' : user.status === 1 ? '禁用后旧 token 立即失效' : '启用'"
                  @click="toggleStatus(user)"
                >
                  {{ user.status === 1 ? '禁用' : '启用' }}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  class="size-7"
                  title="编辑"
                  @click="openEdit(user)"
                >
                  <Pencil class="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  class="size-7 text-destructive hover:text-destructive"
                  :disabled="user.id === me?.id"
                  :title="user.id === me?.id ? '不能删除当前登录账号' : '逻辑删除'"
                  @click="askDelete(user)"
                >
                  <Trash2 class="size-3.5" />
                </Button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <UserFormDialog v-model:open="formOpen" :user="editing" @saved="onSaved" />

    <!-- 删除确认：后端 message 展示在框里，不用一闪而过的 toast -->
    <Dialog
      :open="deleteTarget !== null"
      title="删除用户"
      description="逻辑删除：行还在库里，但各接口查不到、旧 token 立即 401、同名可重新注册"
      @update:open="(open) => !open && closeDelete()"
    >
      <div class="space-y-4">
        <p class="text-sm">
          确定删除「<span class="font-medium">{{ deleteTarget?.username }}</span>」吗？
        </p>
        <p v-if="deleteTarget?.role === 2" class="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          该账号是教师。删除不会级联处理其名下项目，项目的 teacher_id 会指向一个查不到的账号。
        </p>

        <p v-if="deleteError" class="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {{ deleteError }}
        </p>

        <div class="flex justify-end gap-2">
          <Button variant="outline" :disabled="deleting" @click="closeDelete">取消</Button>
          <Button variant="destructive" :disabled="deleting" @click="confirmDelete">
            {{ deleting ? '删除中…' : '确认删除' }}
          </Button>
        </div>
      </div>
    </Dialog>
  </div>
</template>
