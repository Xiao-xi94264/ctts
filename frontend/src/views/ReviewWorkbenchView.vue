<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { Splitpanes, Pane } from 'splitpanes'
import 'splitpanes/dist/splitpanes.css'
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  Inbox,
  Star,
  Trash2,
  User,
} from 'lucide-vue-next'
import type { Submission } from '@/api/types'
import { fetchUsers } from '@/api/user'
import { ALL_PROJECTS, useTaskStore } from '@/stores/task'
import { useSubmissionStore } from '@/stores/submission'
import { useReviewStore } from '@/stores/review'
import { useAppStore } from '@/stores/app'
import { externalUrl, parseReviewedId } from '@/utils/format'
import { toastSuccess } from '@/utils/toast'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Input from '@/components/ui/Input.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import Textarea from '@/components/ui/Textarea.vue'

const taskStore = useTaskStore()
const submissionStore = useSubmissionStore()
const reviewStore = useReviewStore()
const appStore = useAppStore()

const PANEL_KEY = 'review-workbench'

const loading = ref(true)
const error = ref('')

async function load(force = false): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    await Promise.all([
      submissionStore.fetchList(force),
      reviewStore.fetchList({}, force),
      taskStore.fetchPage(ALL_PROJECTS, 1, 100),
    ])
    // 打开就落在第一份待评审上，少一次点击
    if (!selectedId.value) selectedId.value = pending.value[0]?.id ?? null
  } catch (e) {
    error.value = e instanceof Error ? e.message : '工作台加载失败'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void load()
  void loadStudents()
})

/** D23 修复（2026-11-29）：教师现在能查学生名单（D24 放开 GET /users 给教师），
 *  拉一次存成 Record，列表和右栏都用它把 userId 翻译成真实姓名。 */
const studentNames = ref<Record<number, string>>({})

function studentName(userId: number): string {
  return studentNames.value[userId] ?? `学生 #${userId}`
}

/** 拉学生名单。失败不阻塞工作台——名字拿不到就退回「学生 #id」显示。 */
async function loadStudents(): Promise<void> {
  try {
    const students = await fetchUsers(1)
    studentNames.value = Object.fromEntries(students.map((u) => [u.id, u.realName]))
  } catch {
    // 静默：这不是工作台的主数据
  }
}

const tasks = computed(() => taskStore.stateOf(ALL_PROJECTS).list)

function taskOf(taskId: number) {
  return tasks.value.find((item) => item.id === taskId) ?? null
}

function taskTitle(taskId: number): string {
  return taskOf(taskId)?.title ?? `任务 #${taskId}`
}

/** 教师视角：`GET /submissions` 已收窄成「自己项目下的全部提交」 */
const submissions = computed(() => submissionStore.list)
const pending = computed(() => submissions.value.filter((item) => item.status === 1))
const reviewed = computed(() => submissions.value.filter((item) => item.status === 2))

type FilterKey = 'pending' | 'reviewed' | 'all'
const filter = ref<FilterKey>('pending')

const filtered = computed(() => {
  if (filter.value === 'pending') return pending.value
  if (filter.value === 'reviewed') return reviewed.value
  return submissions.value
})

const selectedId = ref<number | null>(null)

const selected = computed<Submission | null>(
  () => submissions.value.find((item) => item.id === selectedId.value) ?? null,
)

/** 当前选中提交已有的评审（教师视角只有自己写的，一条提交只会有一份） */
const existingReview = computed(() =>
  selected.value ? reviewStore.reviewOfSubmission(selected.value.id) : null,
)

/** 状态说已评审、但评审记录不在可见范围里 —— 换过项目负责人才会出现 */
const statusWithoutReview = computed(
  () => selected.value?.status === 2 && !existingReview.value,
)

const selectedTask = computed(() => (selected.value ? taskOf(selected.value.taskId) : null))
const maxScore = computed(() => selectedTask.value?.totalScore ?? 100)

/* ------------------------------ 评分表单 ------------------------------ */

const scoreInput = ref('')
const commentInput = ref('')
const editing = ref(false)
const saving = ref(false)
const formError = ref('')

/** 换一条提交就把表单重置：预填已有评分（改分），或清空（首评） */
function syncForm(): void {
  formError.value = ''
  editing.value = false
  if (existingReview.value) {
    scoreInput.value = String(existingReview.value.score)
    commentInput.value = existingReview.value.comment ?? ''
  } else {
    scoreInput.value = ''
    commentInput.value = ''
  }
}

watch(selectedId, syncForm, { immediate: true })
// 评审新建/删除后 existingReview 变了，表单要跟上
watch(existingReview, () => {
  if (!editing.value) syncForm()
})

function validate(): number | null {
  const raw = scoreInput.value.trim()
  const score = Number(raw)

  // 后端 score 是 INT NOT NULL，没有范围校验——
  // 传 999 或 -5 都能落库。上限只能由前端按任务 totalScore 卡，
  // 这也是「满分」这一列在评审页必须显示出来的原因。
  if (!raw || !Number.isInteger(score)) {
    formError.value = '评分要填整数'
    return null
  }
  if (score < 0 || score > maxScore.value) {
    formError.value = `评分需在 0 到 ${maxScore.value} 之间（本任务满分 ${maxScore.value}）`
    return null
  }
  return score
}

async function save(): Promise<void> {
  formError.value = ''
  if (!selected.value) return

  const score = validate()
  if (score === null) return

  const submissionId = selected.value.id
  saving.value = true
  try {
    if (existingReview.value) {
      await reviewStore.update(existingReview.value.id, {
        score,
        comment: commentInput.value.trim() || null,
      })
      toastSuccess('评分已更新')
    } else {
      await reviewStore.create({
        submissionId,
        score,
        comment: commentInput.value.trim() || null,
      })
      // 后端在同一个事务里把 task_submission.status 改成 2。
      // 本地这份提交列表是它的镜像，必须跟着改，否则左栏还挂着「待评审」，
      // 右栏却已经显示分数——同一个页面自相矛盾。
      submissionStore.applyStatus(submissionId, 2)
      toastSuccess('评审已提交')
    }
    editing.value = false
  } catch (e) {
    const message = e instanceof Error ? e.message : '保存失败'

    // 「该提交已有评审（id=7）」——本地不知道有这份评审（比如别的标签页刚评过），
    // 按提示里的 id 拉回来，直接进入改分模式
    const reviewedId = parseReviewedId(message)
    if (reviewedId) {
      await reviewStore.fetchList({ submissionId }, true)
      submissionStore.applyStatus(submissionId, 2)
      syncForm()
      formError.value = '这条提交已经被评过了，已载入评分，可直接修改'
      return
    }
    formError.value = message
  } finally {
    saving.value = false
  }
}

/* ------------------------------ 删除评审 ------------------------------ */

const deleting = ref(false)

async function removeReview(): Promise<void> {
  if (!existingReview.value || !selected.value) return

  deleting.value = true
  formError.value = ''
  try {
    // 后端同事务把提交状态退回 1
    const removed = await reviewStore.remove(existingReview.value.id)
    if (removed) submissionStore.applyStatus(removed.submissionId, 1)
    toastSuccess('评审已删除，该提交回到待评审')
  } catch (e) {
    formError.value = e instanceof Error ? e.message : '删除失败'
  } finally {
    deleting.value = false
  }
}

/* ------------------------------ 分栏 ------------------------------ */

const leftSize = computed(() => appStore.panelSize(PANEL_KEY, 36))

/**
 * splitpanes v4 的 resized 事件给的是一个对象（`{ panes: [...] }`），
 * 不是 v3 的裸数组——按 v3 文档写会得到一个「panes 不是数组」的运行时错误。
 */
function onResized(payload: { panes: { size: number }[] }): void {
  const first = payload.panes[0]
  if (first) appStore.setPanelSize(PANEL_KEY, first.size)
}
</script>

<template>
  <div class="mx-auto max-w-[1400px] space-y-4">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold tracking-tight">评审工作台</h1>
        <p class="mt-1 text-xs text-muted-foreground">
          待评审 {{ pending.length }} 份，已评审 {{ reviewed.length }} 份。
          只显示你自己项目下的提交；拖动中间的分隔条可以调整左右宽度。
        </p>
      </div>
      <Button variant="outline" size="sm" @click="load(true)">刷新</Button>
    </header>

    <div v-if="loading" class="grid gap-3 lg:grid-cols-[36%_1fr]">
      <div class="space-y-2">
        <Skeleton v-for="i in 5" :key="i" class="h-16" />
      </div>
      <Skeleton class="h-80" />
    </div>

    <div v-else-if="error" class="rounded-lg border border-destructive/30 bg-destructive/5 p-5">
      <p class="text-sm font-medium text-destructive">工作台加载失败</p>
      <p class="mt-1 text-xs text-muted-foreground">{{ error }}</p>
      <Button variant="outline" size="sm" class="mt-3" @click="load(true)">重试</Button>
    </div>

    <EmptyState
      v-else-if="submissions.length === 0"
      title="还没有人提交"
      :description="
        tasks.length === 0
          ? '你还没有下发任务，先去项目里建一个任务'
          : '学生提交后会出现在这里。可以先确认任务已下发、学生已加入项目'
      "
    >
      <RouterLink to="/projects">
        <Button size="sm">去看看项目</Button>
      </RouterLink>
    </EmptyState>

    <template v-else>
      <!-- 固定高度：splitpanes 需要明确的高度，否则 pane 会塌成 0 -->
      <div class="h-[calc(100vh-13rem)] min-h-[520px] overflow-hidden rounded-lg border bg-card">
        <Splitpanes @resized="onResized">
          <Pane :size="leftSize" min-size="26" max-size="58">
            <div class="flex h-full flex-col">
              <div class="flex shrink-0 items-center gap-1 border-b px-3 py-2">
                <button
                  v-for="tab in [
                    { key: 'pending', label: `待评审 ${pending.length}` },
                    { key: 'reviewed', label: `已评审 ${reviewed.length}` },
                    { key: 'all', label: `全部 ${submissions.length}` },
                  ]"
                  :key="tab.key"
                  class="rounded-md px-2.5 py-1 text-xs transition-colors"
                  :class="
                    filter === tab.key
                      ? 'bg-accent font-medium text-accent-foreground'
                      : 'text-muted-foreground hover:bg-accent/60'
                  "
                  @click="filter = tab.key as FilterKey"
                >
                  {{ tab.label }}
                </button>
              </div>

              <div class="min-h-0 flex-1 overflow-y-auto">
                <div v-if="filtered.length === 0" class="px-4 py-10 text-center text-xs text-muted-foreground">
                  <Inbox class="mx-auto mb-2 size-6 opacity-60" />
                  {{ filter === 'pending' ? '没有待评审的提交了' : '这里还没有记录' }}
                </div>

                <!-- TransitionGroup：评审完一条，那条要「看着它退场」，不能瞬间消失。
                     name="list" 的样式在文件底部，enter/leave 配对出现。 -->
                <TransitionGroup name="list" tag="div">
                  <button
                    v-for="item in filtered"
                    :key="item.id"
                    class="flex w-full items-start gap-2 border-b px-3 py-2.5 text-left transition-colors last:border-b-0 hover:bg-accent/50"
                    :class="item.id === selectedId ? 'bg-accent' : ''"
                    @click="selectedId = item.id"
                  >
                  <component
                    :is="item.status === 2 ? CheckCircle2 : Circle"
                    class="mt-0.5 size-3.5 shrink-0"
                    :class="item.status === 2 ? 'text-emerald-600' : 'text-amber-500'"
                  />
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-sm font-medium">{{ taskTitle(item.taskId) }}</span>
                    <span class="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      <span class="inline-flex items-center gap-0.5">
                        <User class="size-3" />
                        {{ studentName(item.userId) }}
                      </span>
                      <span>{{ item.submitTime.slice(5, 16) }}</span>
                      <span v-if="item.status === 2">已评</span>
                    </span>
                  </span>
                </button>
                </TransitionGroup>
              </div>
            </div>
          </Pane>

          <Pane>
            <div class="h-full overflow-y-auto">
              <div v-if="!selected" class="flex h-full items-center justify-center px-6 text-center">
                <div>
                  <Inbox class="mx-auto mb-2 size-8 text-muted-foreground/60" />
                  <p class="text-sm font-medium">从左侧选一份提交</p>
                  <p class="mt-1 text-xs text-muted-foreground">选中后这里会显示内容与评分表单</p>
                </div>
              </div>

              <div v-else class="space-y-5 p-5">
                <header class="space-y-2">
                  <div class="flex flex-wrap items-center gap-2">
                    <RouterLink
                      :to="`/tasks/${selected.taskId}`"
                      class="text-base font-semibold hover:underline"
                    >
                      {{ taskTitle(selected.taskId) }}
                    </RouterLink>
                    <Badge :variant="selected.status === 2 ? 'success' : 'warning'">
                      {{ selected.status === 2 ? '已评审' : '待评审' }}
                    </Badge>
                  </div>
                  <div class="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span class="inline-flex items-center gap-1">
                      <User class="size-3" />
                      {{ studentName(selected.userId) }}
                    </span>
                    <span class="inline-flex items-center gap-1">
                      <CalendarClock class="size-3" />
                      {{ selected.submitTime }}
                    </span>
                    <span class="inline-flex items-center gap-1">
                      <Star class="size-3" />
                      满分 {{ maxScore }} 分
                    </span>
                  </div>
                </header>

                <section class="space-y-2">
                  <h2 class="text-sm font-medium">提交内容</h2>
                  <div class="rounded-md border bg-muted/30 p-3">
                    <p
                      v-if="selected.content"
                      class="whitespace-pre-wrap break-words text-sm leading-relaxed"
                    >{{ selected.content }}</p>
                    <p v-else class="text-xs text-muted-foreground">（没有文字内容，只交了附件）</p>
                  </div>

                  <a
                    v-if="externalUrl(selected.fileUrl)"
                    :href="externalUrl(selected.fileUrl) ?? '#'"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    <ExternalLink class="size-3" />
                    {{ selected.fileUrl }}
                  </a>
                  <p v-else-if="selected.fileUrl" class="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <FileText class="size-3" />
                    {{ selected.fileUrl }}
                  </p>
                </section>

                <section class="space-y-3 border-t pt-4">
                  <div class="flex items-center justify-between">
                    <h2 class="text-sm font-medium">
                      {{ existingReview ? '评分' : '给出评分' }}
                    </h2>
                    <div v-if="existingReview && !editing" class="flex items-center gap-1">
                      <Button variant="outline" size="sm" @click="editing = true">修改评分</Button>
                      <Button
                        variant="outline"
                        size="sm"
                        class="text-destructive"
                        :disabled="deleting"
                        @click="removeReview"
                      >
                        <Trash2 class="size-3.5" />
                        {{ deleting ? '删除中…' : '删除评审' }}
                      </Button>
                    </div>
                  </div>

                  <!-- 已评审且不在编辑态：只读展示 -->
                  <div
                    v-if="existingReview && !editing"
                    class="space-y-2 rounded-md border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900 dark:bg-emerald-900/20"
                  >
                    <p class="text-lg font-semibold text-emerald-700 dark:text-emerald-300">
                      {{ existingReview.score }}
                      <span class="text-xs font-normal text-muted-foreground">/ {{ maxScore }}</span>
                    </p>
                    <p class="whitespace-pre-wrap text-sm">
                      {{ existingReview.comment || '（没有写评语）' }}
                    </p>
                    <p class="text-xs text-muted-foreground">
                      评审于 {{ existingReview.reviewTime }} ·
                      <RouterLink :to="`/reviews/${existingReview.id}`" class="text-primary hover:underline">
                        单页查看
                      </RouterLink>
                    </p>
                  </div>

                  <p
                    v-else-if="statusWithoutReview"
                    class="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-900/20 dark:text-amber-300"
                  >
                    这条提交已标记为「已评审」，但评分记录不在你的可见范围内（评审人不是你）。
                  </p>

                  <!-- 首评 / 改分 -->
                  <form v-else class="space-y-3" @submit.prevent="save">
                    <div class="space-y-1.5">
                      <label for="score" class="text-sm">分数</label>
                      <div class="flex items-center gap-2">
                        <Input
                          id="score"
                          v-model="scoreInput"
                          type="number"
                          class="w-28"
                          :placeholder="`0 - ${maxScore}`"
                        />
                        <span class="text-xs text-muted-foreground">满分 {{ maxScore }} 分</span>
                      </div>
                    </div>

                    <div class="space-y-1.5">
                      <label for="comment" class="text-sm">评语</label>
                      <Textarea
                        id="comment"
                        v-model="commentInput"
                        :rows="4"
                        placeholder="指出做得好的地方与需要改的地方。评语可以为空，分数不能。"
                      />
                    </div>

                    <p v-if="formError" class="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                      {{ formError }}
                    </p>

                    <div class="flex justify-end gap-2">
                      <Button
                        v-if="editing"
                        variant="outline"
                        type="button"
                        :disabled="saving"
                        @click="syncForm"
                      >
                        取消
                      </Button>
                      <Button type="submit" :disabled="saving">
                        {{ saving ? '保存中…' : existingReview ? '保存修改' : '提交评审' }}
                      </Button>
                    </div>
                  </form>
                </section>
              </div>
            </div>
          </Pane>
        </Splitpanes>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* 不用 splitpanes 的 default-theme：它给 pane 写死 #f2f2f2 底色，暗色主题下会刺眼。
   只保留结构样式，颜色交给主题变量。 */
:deep(.splitpanes__splitter) {
  width: 6px;
  flex-shrink: 0;
  position: relative;
  cursor: col-resize;
  background-color: hsl(var(--border));
  transition: background-color 0.15s;
}

:deep(.splitpanes__splitter:hover) {
  background-color: hsl(var(--ring) / 0.55);
}

:deep(.splitpanes__pane) {
  overflow: hidden;
}

/* 左栏提交列表的增删过渡（P5）：评审完一条，那条缩小淡出退场，
   其余的平滑上移补位。move 必须有——它是「补位动画」的本体。 */
.list-enter-active,
.list-leave-active {
  transition: all 0.25s ease;
}

.list-enter-from,
.list-leave-to {
  opacity: 0;
  transform: translateX(-8px);
}

.list-leave-active {
  position: absolute;
  width: 100%;
}

.list-move {
  transition: transform 0.25s ease;
}
</style>
