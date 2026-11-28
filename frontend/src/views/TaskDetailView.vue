<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ArrowLeft, CalendarClock, Pencil, Send, Trash2, Trophy } from 'lucide-vue-next'
import type { Task } from '@/api/types'
import { HttpError } from '@/utils/request'
import { useTaskStore } from '@/stores/task'
import { useProjectStore } from '@/stores/project'
import { useSubmissionStore } from '@/stores/submission'
import { useUserStore } from '@/stores/user'
import { deadlineState } from '@/utils/format'
import { toastSuccess } from '@/utils/toast'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Dialog from '@/components/ui/Dialog.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import TaskFormDialog from '@/components/business/TaskFormDialog.vue'

const route = useRoute()
const router = useRouter()
const taskStore = useTaskStore()
const projectStore = useProjectStore()
const submissionStore = useSubmissionStore()
const userStore = useUserStore()

const taskId = computed(() => Number(route.params.id))
const task = ref<Task | null>(null)
const loading = ref(true)
const error = ref('')
const notFound = ref(false)

const project = computed(() =>
  task.value ? (projectStore.byId.get(task.value.projectId) ?? null) : null,
)

/**
 * 详情页重新拉一次，不复用列表里的对象：
 * 列表可能是几分钟前的缓存，而这里的「截止时间/满分」要用于判断能不能提交。
 */
async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  notFound.value = false
  try {
    task.value = await taskStore.fetchOne(taskId.value)
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) notFound.value = true
    else error.value = e instanceof Error ? e.message : '任务加载失败'
  } finally {
    loading.value = false
  }
}

watch(taskId, () => void load(), { immediate: true })

onMounted(() => {
  void projectStore.fetchList()
  // 学生要判断「这个任务我交过没有」。GET /submissions 在学生视角只返回自己的，
  // 一次拉全再按 taskId 索引，比进每个任务详情都单查一次省事（store 内有缓存）
  if (userStore.isStudent) void submissionStore.fetchList()
})

/** 只有「教师 + 这个项目是他自己的」才出现编辑与删除 */
const canManage = computed(
  () => userStore.isTeacher && project.value?.teacherId === userStore.userInfo?.id,
)

/** 学生视角：我在这条任务上的提交（没交过就是 null） */
const mySubmission = computed(() =>
  userStore.isStudent ? submissionStore.submissionOfTask(taskId.value) : null,
)

const deadline = computed(() => (task.value ? deadlineState(task.value.deadline) : null))

/* ------------------------------ 编辑 ------------------------------ */

const formOpen = ref(false)

/* ------------------------------ 删除 ------------------------------ */

const deleteOpen = ref(false)
const deleting = ref(false)
const deleteError = ref('')

function openDelete(): void {
  deleteError.value = ''
  deleteOpen.value = true
}

async function confirmDelete(): Promise<void> {
  if (!task.value) return

  deleting.value = true
  deleteError.value = ''
  try {
    await taskStore.remove(task.value.id, task.value.projectId)
    toastSuccess('任务已删除')
    deleteOpen.value = false
    void router.push(`/projects/${task.value.projectId}/tasks`)
  } catch (e) {
    deleteError.value = e instanceof Error ? e.message : '删除失败'
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-5">
    <RouterLink
      :to="task ? `/projects/${task.projectId}/tasks` : '/projects'"
      class="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft class="size-3.5" />
      {{ project ? `返回「${project.title}」` : '返回' }}
    </RouterLink>

    <div v-if="loading" class="space-y-3">
      <Skeleton class="h-8 w-1/2" />
      <Skeleton class="h-32" />
    </div>

    <div v-else-if="notFound" class="rounded-lg border bg-card p-8 text-center">
      <p class="text-sm font-medium">任务不存在或已删除</p>
      <p class="mt-1 text-xs text-muted-foreground">它可能已被教师删除，或被移出了你所在的项目</p>
      <RouterLink to="/tasks" class="mt-4 inline-block text-xs text-primary hover:underline">
        去看全部任务
      </RouterLink>
    </div>

    <div v-else-if="error" class="rounded-lg border border-destructive/30 bg-destructive/5 p-5">
      <p class="text-sm font-medium text-destructive">任务加载失败</p>
      <p class="mt-1 text-xs text-muted-foreground">{{ error }}</p>
      <Button variant="outline" size="sm" class="mt-3" @click="load">重试</Button>
    </div>

    <template v-else-if="task">
      <header class="space-y-2">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <h1 class="text-xl font-semibold tracking-tight">{{ task.title }}</h1>

          <div v-if="canManage" class="flex items-center gap-1">
            <Button variant="outline" size="sm" @click="formOpen = true">
              <Pencil class="size-3.5" />
              编辑
            </Button>
            <Button variant="outline" size="sm" class="text-destructive" @click="openDelete">
              <Trash2 class="size-3.5" />
              删除
            </Button>
          </div>

          <!-- 学生：交过就有状态与「修改」，没交过就是「提交成果」 -->
          <div v-else-if="userStore.isStudent" class="flex items-center gap-2">
            <Badge v-if="mySubmission" :variant="mySubmission.status === 2 ? 'success' : 'warning'">
              {{ mySubmission.status === 2 ? '已评审' : '已提交 · 待评审' }}
            </Badge>
            <RouterLink :to="`/tasks/${task.id}/submit`">
              <Button :variant="mySubmission ? 'outline' : 'default'" size="sm">
                <Send class="size-3.5" />
                {{ mySubmission ? '修改提交' : '提交成果' }}
              </Button>
            </RouterLink>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <RouterLink
            v-if="project"
            :to="`/projects/${project.id}/tasks`"
            class="inline-flex items-center gap-1 hover:text-foreground"
          >
            <ArrowLeft class="size-3" />
            {{ project.title }}
          </RouterLink>
          <span v-else>项目 #{{ task.projectId }}</span>
          <span>·</span>
          <span>创建于 {{ task.createTime }}</span>
        </div>
      </header>

      <section class="grid gap-3 sm:grid-cols-2">
        <div class="rounded-lg border bg-card p-4">
          <p class="flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarClock class="size-3.5" />
            截止时间
          </p>
          <p class="mt-1.5 text-sm font-medium">{{ task.deadline }}</p>
          <Badge
            v-if="deadline"
            class="mt-2"
            :variant="deadline.tone === 'overdue' ? 'danger' : deadline.tone === 'soon' ? 'warning' : 'muted'"
          >
            {{ deadline.text }}
          </Badge>
        </div>

        <div class="rounded-lg border bg-card p-4">
          <p class="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Trophy class="size-3.5" />
            满分
          </p>
          <p class="mt-1.5 text-sm font-medium">{{ task.totalScore }} 分</p>
          <p class="mt-2 text-xs text-muted-foreground">最后更新 {{ task.updateTime }}</p>
        </div>
      </section>

      <section class="rounded-lg border bg-card p-5">
        <h2 class="text-sm font-medium">任务说明</h2>
        <p class="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
          {{ task.description || '教师没有填写任务说明。' }}
        </p>
      </section>
    </template>

    <TaskFormDialog
      v-if="task"
      v-model:open="formOpen"
      :project-id="task.projectId"
      :task="task"
      @saved="(saved) => (task = saved)"
    />

    <Dialog
      :open="deleteOpen"
      title="删除任务"
      description="逻辑删除；任务下还有提交时不允许删除"
      @update:open="(open) => !open && (deleteOpen = false)"
    >
      <div class="space-y-4">
        <p class="text-sm">
          确定删除「<span class="font-medium">{{ task?.title }}</span>」吗？
        </p>

        <p v-if="deleteError" class="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {{ deleteError }}
        </p>

        <div class="flex justify-end gap-2">
          <Button variant="outline" :disabled="deleting" @click="deleteOpen = false">取消</Button>
          <Button variant="destructive" :disabled="deleting" @click="confirmDelete">
            {{ deleting ? '删除中…' : '确认删除' }}
          </Button>
        </div>
      </div>
    </Dialog>
  </div>
</template>
