<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { CalendarClock, ExternalLink, FileText, Pencil, Star, Trash2 } from 'lucide-vue-next'
import type { Submission } from '@/api/types'
import { ALL_PROJECTS, useTaskStore } from '@/stores/task'
import { useSubmissionStore } from '@/stores/submission'
import { useReviewStore } from '@/stores/review'
import { externalUrl } from '@/utils/format'
import { toastSuccess } from '@/utils/toast'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Dialog from '@/components/ui/Dialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'

const taskStore = useTaskStore()
const submissionStore = useSubmissionStore()
const reviewStore = useReviewStore()

const loading = ref(true)
const error = ref('')

/**
 * 学生视角的两个请求就能拼出整页：
 *   GET /submissions  → 自己交的全部（后端已按角色收窄）
 *   GET /reviews      → 自己提交收到的全部评审（同样收窄）
 * 后者一次拿全再按 submissionId 建 Map，比「每条提交查一次」少 N-1 次请求。
 */
async function load(force = false): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    await Promise.all([
      submissionStore.fetchList(force),
      reviewStore.fetchList({}, force),
      // 任务标题要另取：提交记录里只有 taskId
      taskStore.fetchPage(ALL_PROJECTS, 1, 100),
    ])
  } catch (e) {
    error.value = e instanceof Error ? e.message : '加载失败'
  } finally {
    loading.value = false
  }
}

onMounted(() => void load())

const tasks = computed(() => taskStore.stateOf(ALL_PROJECTS).list)

function taskOf(taskId: number) {
  return tasks.value.find((item) => item.id === taskId) ?? null
}

function taskTitle(taskId: number): string {
  return taskOf(taskId)?.title ?? `任务 #${taskId}`
}

function scoreOf(submission: Submission): string {
  const review = reviewStore.reviewOfSubmission(submission.id)
  if (!review) return '—'
  const total = taskOf(submission.taskId)?.totalScore
  return total ? `${review.score} / ${total}` : String(review.score)
}

const reviewedCount = computed(
  () => submissionStore.mine.filter((item) => item.status === 2).length,
)

/* ------------------------------ 撤回 ------------------------------ */

const deleteTarget = ref<Submission | null>(null)
const deleting = ref(false)
const deleteError = ref('')

function askDelete(submission: Submission): void {
  deleteTarget.value = submission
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
    await submissionStore.remove(deleteTarget.value.id)
    // 后端同事务级联逻辑删除了这条提交的评审，本地缓存必须跟着刷新，
    // 否则「我的提交」里已经没这条了，评审 Map 里还留着它的分数
    await reviewStore.fetchList({}, true)
    toastSuccess('提交已撤回，可以重新提交')
    deleteTarget.value = null
  } catch (e) {
    deleteError.value = e instanceof Error ? e.message : '撤回失败'
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-5">
    <header class="space-y-1">
      <h1 class="text-xl font-semibold tracking-tight">我的提交</h1>
      <p class="text-xs text-muted-foreground">
        共 {{ submissionStore.mine.length }} 份，其中 {{ reviewedCount }} 份已出分。
        后端只返回你自己的提交，看不到同学的。
      </p>
    </header>

    <div v-if="loading" class="space-y-2">
      <Skeleton v-for="i in 4" :key="i" class="h-20" />
    </div>

    <div v-else-if="error" class="rounded-lg border border-destructive/30 bg-destructive/5 p-5">
      <p class="text-sm font-medium text-destructive">加载失败</p>
      <p class="mt-1 text-xs text-muted-foreground">{{ error }}</p>
      <Button variant="outline" size="sm" class="mt-3" @click="load(true)">重试</Button>
    </div>

    <EmptyState
      v-else-if="submissionStore.mine.length === 0"
      title="还没有提交过任何任务"
      description="从任务列表进入任务详情，点「提交成果」即可。每个任务只能提交一份，之后可以修改。"
    >
      <RouterLink to="/tasks">
        <Button size="sm">去看任务</Button>
      </RouterLink>
    </EmptyState>

    <TransitionGroup v-else name="sub" tag="div" class="relative space-y-3">
      <article
        v-for="submission in submissionStore.mine"
        :key="submission.id"
        class="rounded-lg border bg-card p-4"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <RouterLink
                :to="`/tasks/${submission.taskId}`"
                class="text-sm font-medium hover:underline"
              >
                {{ taskTitle(submission.taskId) }}
              </RouterLink>
              <Badge :variant="submission.status === 2 ? 'success' : 'warning'">
                {{ submission.status === 2 ? '已评审' : '待评审' }}
              </Badge>
            </div>

            <p class="line-clamp-2 text-xs text-muted-foreground">
              {{ submission.content || '（只交了附件）' }}
            </p>

            <div class="flex flex-wrap items-center gap-3 pt-0.5 text-xs text-muted-foreground">
              <span class="inline-flex items-center gap-1">
                <CalendarClock class="size-3" />
                {{ submission.submitTime }}
              </span>
              <span class="inline-flex items-center gap-1">
                <Star class="size-3" />
                {{ scoreOf(submission) }} 分
              </span>
              <a
                v-if="externalUrl(submission.fileUrl)"
                :href="externalUrl(submission.fileUrl) ?? '#'"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1 text-primary hover:underline"
              >
                <ExternalLink class="size-3" />
                附件
              </a>
              <span v-else-if="submission.fileUrl" class="inline-flex items-center gap-1">
                <FileText class="size-3" />
                {{ submission.fileUrl }}
              </span>
            </div>
          </div>

          <!-- shrink-0：标题很长时宁可让左侧文本换行，也不要把按钮压扁 -->
          <div class="flex shrink-0 items-center gap-1">
            <RouterLink
              v-if="reviewStore.reviewOfSubmission(submission.id)"
              :to="`/reviews/${reviewStore.reviewOfSubmission(submission.id)?.id}`"
            >
              <Button variant="outline" size="sm">
                <Star class="size-3.5" />
                查看评分
              </Button>
            </RouterLink>
            <RouterLink :to="`/tasks/${submission.taskId}/submit`">
              <Button variant="outline" size="sm">
                <Pencil class="size-3.5" />
                修改
              </Button>
            </RouterLink>
            <Button
              variant="outline"
              size="sm"
              class="text-destructive"
              @click="askDelete(submission)"
            >
              <Trash2 class="size-3.5" />
              撤回
            </Button>
          </div>
        </div>
      </article>
    </TransitionGroup>

    <Dialog
      :open="deleteTarget !== null"
      title="撤回提交"
      description="撤回会同时删除这条提交收到的评审，之后可以重新提交"
      @update:open="(open) => !open && closeDelete()"
    >
      <div class="space-y-4">
        <p class="text-sm">
          确定撤回「<span class="font-medium">{{ deleteTarget ? taskTitle(deleteTarget.taskId) : '' }}</span>」的提交吗？
        </p>
        <p class="text-xs text-muted-foreground">
          这是一次逻辑删除，记录仍在库中但不再展示。已经给出的评分会一并作废。
        </p>

        <p v-if="deleteError" class="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {{ deleteError }}
        </p>

        <div class="flex justify-end gap-2">
          <Button variant="outline" :disabled="deleting" @click="closeDelete">取消</Button>
          <Button variant="destructive" :disabled="deleting" @click="confirmDelete">
            {{ deleting ? '撤回中…' : '确认撤回' }}
          </Button>
        </div>
      </div>
    </Dialog>
  </div>
</template>

<style scoped>
/* 提交列表的增删过渡（P5）：撤回一条提交时它缩小淡出，其余补位。 */
.sub-enter-active,
.sub-leave-active {
  transition: all 0.25s ease;
}

.sub-enter-from,
.sub-leave-to {
  opacity: 0;
  transform: scale(0.96);
}

.sub-leave-active {
  position: absolute;
  width: 100%;
}

.sub-move {
  transition: transform 0.25s ease;
}
</style>
