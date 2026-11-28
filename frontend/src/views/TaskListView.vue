<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-vue-next'
import type { Task } from '@/api/types'
import { ALL_PROJECTS, useTaskStore } from '@/stores/task'
import { useProjectStore } from '@/stores/project'
import { useUserStore } from '@/stores/user'
import { deadlineState, type DeadlineTone } from '@/utils/format'
import { toastSuccess } from '@/utils/toast'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Dialog from '@/components/ui/Dialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Pagination from '@/components/ui/Pagination.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import TaskFormDialog from '@/components/business/TaskFormDialog.vue'

const route = useRoute()
const router = useRouter()
const taskStore = useTaskStore()
const projectStore = useProjectStore()
const userStore = useUserStore()

/**
 * 一个组件服务两条路由：
 *   /tasks                    → 全局任务（projectId = 0）
 *   /projects/:projectId/tasks → 某个项目下的任务
 * 差别的全部影响都在「查询参数里带不带 projectId」，页面结构完全一样。
 */
const projectId = computed(() => {
  const raw = route.params.projectId
  const value = Number(Array.isArray(raw) ? raw[0] : raw)
  return Number.isFinite(value) && value > 0 ? value : ALL_PROJECTS
})

const isGlobal = computed(() => projectId.value === ALL_PROJECTS)

/** 按项目分开的分页状态，切换项目不会互相覆盖 */
const state = computed(() => taskStore.stateOf(projectId.value))

const project = computed(() =>
  isGlobal.value ? null : (projectStore.byId.get(projectId.value) ?? null),
)

const pageSize = ref(10)

/** 只有教师能管任务；且只能管自己项目下的 */
const canManage = computed(() => userStore.isTeacher)
const canManageHere = computed(
  () => canManage.value && !isGlobal.value && project.value?.teacherId === userStore.userInfo?.id,
)

function load(page = 1, force = false): void {
  void taskStore.fetchPage(projectId.value, page, pageSize.value, force)
}

// projectId 或 pageSize 变了就回到第 1 页重新查
watch([projectId, pageSize], () => load(1), { immediate: true })

onMounted(() => {
  // 需要项目名与「切项目」下拉，所以顺带把项目列表拉一次（store 里已做缓存）
  void projectStore.fetchList()
})

function projectName(id: number): string {
  return projectStore.byId.get(id)?.title ?? `项目 #${id}`
}

function toneVariant(tone: DeadlineTone): 'danger' | 'warning' | 'muted' {
  if (tone === 'overdue') return 'danger'
  if (tone === 'soon') return 'warning'
  return 'muted'
}

function switchProject(value: string): void {
  if (value === 'all') void router.push('/tasks')
  else void router.push(`/projects/${value}/tasks`)
}

/* ---------------------------- 新建 / 编辑 ---------------------------- */

const formOpen = ref(false)
const editing = ref<Task | null>(null)

function openCreate(): void {
  editing.value = null
  formOpen.value = true
}

function openEdit(task: Task): void {
  editing.value = task
  formOpen.value = true
}

function afterSaved(): void {
  // store 已把缓存标脏，这里按当前页码重新拉一次
  load(state.value.page, true)
}

/* ------------------------------ 删除 ------------------------------ */

const deleteTarget = ref<Task | null>(null)
const deleting = ref(false)
const deleteError = ref('')

function askDelete(task: Task): void {
  deleteTarget.value = task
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
    await taskStore.remove(deleteTarget.value.id, deleteTarget.value.projectId)
    toastSuccess('任务已删除')
    deleteTarget.value = null

    // 删掉当前页最后一条时，页码可能越界，回退一页
    const page = state.value.page
    if (state.value.list.length === 0 && page > 1) load(page - 1, true)
    else load(page, true)
  } catch (e) {
    // 任务下有提交时 400「任务下还有 N 个提交，不能删除」
    deleteError.value = e instanceof Error ? e.message : '删除失败'
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-5">
    <!-- 标题 -->
    <header class="space-y-2">
      <RouterLink
        v-if="!isGlobal"
        to="/projects"
        class="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft class="size-3.5" />
        返回项目列表
      </RouterLink>

      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 class="text-xl font-semibold tracking-tight">
            {{ isGlobal ? '全部任务' : (project?.title ?? `项目 #${projectId}`) }}
          </h1>
          <p class="mt-1 text-xs text-muted-foreground">
            <template v-if="isGlobal">跨项目的任务总览，按项目分组请进入具体项目</template>
            <template v-else-if="project">{{ project.startDate }} 至 {{ project.endDate }}</template>
            <template v-else>项目信息加载中…</template>
          </p>
        </div>

        <div class="flex items-center gap-2">
          <select
            v-if="isGlobal"
            class="h-9 rounded-md border border-input bg-background px-2 text-sm"
            :value="'all'"
            @change="switchProject(($event.target as HTMLSelectElement).value)"
          >
            <option value="all">全部项目</option>
            <option v-for="item in projectStore.list" :key="item.id" :value="String(item.id)">
              {{ item.title }}
            </option>
          </select>

          <Button v-if="canManageHere" size="sm" @click="openCreate">
            <Plus class="size-4" />
            新建任务
          </Button>
        </div>
      </div>
    </header>

    <!-- 四态 -->
    <div v-if="state.loading" class="space-y-2">
      <Skeleton v-for="i in 4" :key="i" class="h-16" />
    </div>

    <div v-else-if="state.error" class="rounded-lg border border-destructive/30 bg-destructive/5 p-5">
      <p class="text-sm font-medium text-destructive">任务列表加载失败</p>
      <p class="mt-1 text-xs text-muted-foreground">{{ state.error }}</p>
      <Button variant="outline" size="sm" class="mt-3" @click="load(state.page, true)">重试</Button>
    </div>

    <EmptyState
      v-else-if="state.list.length === 0"
      title="还没有任务"
      :description="
        canManageHere
          ? '给这个项目下发第一个任务，学生就能在任务列表里看到'
          : '教师还没有下发任务，稍后再来看看'
      "
    >
      <Button v-if="canManageHere" @click="openCreate">
        <Plus class="size-4" />
        新建任务
      </Button>
    </EmptyState>

    <template v-else>
      <div class="divide-y rounded-lg border bg-card">
        <div
          v-for="task in state.list"
          :key="task.id"
          class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
        >
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <RouterLink :to="`/tasks/${task.id}`" class="text-sm font-medium hover:underline">
                {{ task.title }}
              </RouterLink>
              <Badge v-if="isGlobal" variant="outline" class="font-normal">
                {{ projectName(task.projectId) }}
              </Badge>
            </div>
            <p class="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
              {{ task.description || '暂无说明' }}
            </p>
          </div>

          <div class="flex items-center gap-3 text-xs text-muted-foreground">
            <span class="hidden sm:inline">{{ task.deadline }}</span>
            <Badge :variant="toneVariant(deadlineState(task.deadline).tone)">
              {{ deadlineState(task.deadline).text }}
            </Badge>
            <span class="whitespace-nowrap">{{ task.totalScore }} 分</span>
          </div>

          <div v-if="canManageHere" class="flex items-center gap-1">
            <Button variant="ghost" size="icon" class="size-7" title="编辑" @click="openEdit(task)">
              <Pencil class="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              class="size-7 text-destructive hover:text-destructive"
              title="删除"
              @click="askDelete(task)"
            >
              <Trash2 class="size-3.5" />
            </Button>
          </div>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2 text-xs text-muted-foreground">
          每页
          <select
            v-model.number="pageSize"
            class="h-8 rounded-md border border-input bg-background px-1.5"
          >
            <option :value="10">10</option>
            <option :value="20">20</option>
            <option :value="50">50</option>
          </select>
          条
        </div>

        <Pagination
          :page="state.page"
          :page-size="state.pageSize"
          :total="state.total"
          :disabled="state.loading"
          @update:page="(next) => load(next)"
        />
      </div>
    </template>

    <TaskFormDialog
      v-model:open="formOpen"
      :project-id="projectId"
      :task="editing"
      @saved="afterSaved"
    />

    <Dialog
      :open="deleteTarget !== null"
      title="删除任务"
      description="逻辑删除；任务下还有提交时不允许删除"
      @update:open="(open) => !open && closeDelete()"
    >
      <div class="space-y-4">
        <p class="text-sm">
          确定删除「<span class="font-medium">{{ deleteTarget?.title }}</span>」吗？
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
