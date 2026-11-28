<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { AlertCircle, ArrowLeft, CalendarClock, Paperclip, Send, Trophy } from 'lucide-vue-next'
import type { Task } from '@/api/types'
import { useSubmissionStore } from '@/stores/submission'
import { useTaskStore } from '@/stores/task'
import { deadlineState, externalUrl, parseSubmittedId } from '@/utils/format'
import { toastSuccess } from '@/utils/toast'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Input from '@/components/ui/Input.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import Textarea from '@/components/ui/Textarea.vue'

const route = useRoute()
const router = useRouter()
const taskStore = useTaskStore()
const submissionStore = useSubmissionStore()

const taskId = computed(() => Number(route.params.id))

const task = ref<Task | null>(null)
const loading = ref(true)
const error = ref('')
const notFound = ref(false)

/**
 * 「交过没有」由本地缓存判断，缓存来自 `GET /submissions`（学生视角就是自己的全部）。
 * 有记录 = 改交模式（PUT），没有 = 首交（POST）。
 * 两种模式的差别只有 HTTP 方法和按钮文案，没有必要拆成两个页面两个路由。
 */
const existing = computed(() => submissionStore.submissionOfTask(taskId.value))

const content = ref('')
const fileUrl = ref('')
const submitting = ref(false)
const formError = ref('')
const notice = ref('')

/** 截止时间过了不阻止提交（后端也不拦），只提醒——是否算迟交由教师判断 */
const deadline = computed(() => (task.value ? deadlineState(task.value.deadline) : null))

function fillForm(): void {
  content.value = existing.value?.content ?? ''
  fileUrl.value = existing.value?.fileUrl ?? ''
}

async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  notFound.value = false
  try {
    task.value = await taskStore.fetchOne(taskId.value)
    await submissionStore.fetchList()
    fillForm()
  } catch (e) {
    if (e && typeof e === 'object' && 'status' in e && (e as { status?: number }).status === 404) {
      notFound.value = true
    } else {
      error.value = e instanceof Error ? e.message : '任务加载失败'
    }
  } finally {
    loading.value = false
  }
}

onMounted(load)

async function submit(): Promise<void> {
  formError.value = ''
  notice.value = ''

  const text = content.value.trim()
  const url = fileUrl.value.trim()

  // 后端只要求 taskId，空内容也能落库。
  // 但那会产生一条「什么都没交」的记录把任务占住（一个任务只能交一份），
  // 所以这一条约束放在前端：内容与附件至少给一个。
  if (!text && !url) {
    formError.value = '提交内容与附件地址至少填写一项'
    return
  }

  submitting.value = true
  try {
    if (existing.value) {
      await submissionStore.update(existing.value.id, { content: text, fileUrl: url || null })
      toastSuccess('提交已更新')
    } else {
      await submissionStore.submit({ taskId: taskId.value, content: text, fileUrl: url || null })
      toastSuccess('提交成功')
    }
    void router.push(`/tasks/${taskId.value}`)
  } catch (e) {
    const message = e instanceof Error ? e.message : '提交失败'

    // 本地认为没交过、后端却有一份（比如在另一台设备交过）。
    // 后端提示里带出了那条记录的 id，拉回来直接切进改交模式，
    // 不用让用户自己去「我的提交」里找。
    const submittedId = parseSubmittedId(message)
    if (submittedId) {
      try {
        submissionStore.remember(await submissionStore.fetchOne(submittedId))
        fillForm()
        notice.value = '这个任务你已经提交过了，已为你切换到修改模式'
        return
      } catch {
        /* 拉取失败就退回展示原始提示 */
      }
    }
    formError.value = message
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-2xl space-y-5">
    <RouterLink
      :to="taskId ? `/tasks/${taskId}` : '/tasks'"
      class="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft class="size-3.5" />
      返回任务详情
    </RouterLink>

    <div v-if="loading" class="space-y-3">
      <Skeleton class="h-7 w-1/2" />
      <Skeleton class="h-40" />
    </div>

    <div v-else-if="notFound" class="rounded-lg border bg-card p-8 text-center">
      <p class="text-sm font-medium">任务不存在或已删除</p>
      <RouterLink to="/tasks" class="mt-3 inline-block text-xs text-primary hover:underline">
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
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="text-xl font-semibold tracking-tight">
            {{ existing ? '修改提交' : '提交成果' }}
          </h1>
          <Badge v-if="existing" :variant="existing.status === 2 ? 'success' : 'warning'">
            {{ existing.status === 2 ? '已评审' : '待评审' }}
          </Badge>
        </div>
        <p class="text-sm text-muted-foreground">
          任务：<span class="text-foreground">{{ task.title }}</span>
        </p>
        <div class="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span class="inline-flex items-center gap-1">
            <CalendarClock class="size-3.5" />
            {{ task.deadline }}
          </span>
          <span class="inline-flex items-center gap-1">
            <Trophy class="size-3.5" />
            满分 {{ task.totalScore }} 分
          </span>
          <Badge
            v-if="deadline"
            :variant="deadline.tone === 'overdue' ? 'danger' : deadline.tone === 'soon' ? 'warning' : 'muted'"
          >
            {{ deadline.text }}
          </Badge>
        </div>
      </header>

      <p
        v-if="deadline?.tone === 'overdue'"
        class="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-900/20 dark:text-amber-300"
      >
        <AlertCircle class="mt-0.5 size-3.5 shrink-0" />
        已超过截止时间，仍可提交，但可能被记为迟交
      </p>

      <form class="space-y-4 rounded-lg border bg-card p-5" @submit.prevent="submit">
        <div class="space-y-1.5">
          <label for="content" class="text-sm font-medium">提交内容</label>
          <Textarea
            id="content"
            v-model="content"
            :rows="10"
            placeholder="写清你做了什么、怎么验证的。也可以只贴一个仓库地址或文件路径。"
          />
          <p class="text-xs text-muted-foreground">
            纯文本，不做富文本编辑。代码片段直接贴，保留换行。
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="fileUrl" class="flex items-center gap-1.5 text-sm font-medium">
            <Paperclip class="size-3.5" />
            附件地址
            <span class="text-xs font-normal text-muted-foreground">可选</span>
          </label>
          <Input id="fileUrl" v-model="fileUrl" placeholder="https://github.com/you/ctts 或文件路径" />
          <p class="text-xs text-muted-foreground">
            后端只存这个字符串，不校验、也不会上传文件。只有 http(s) 开头的才会显示成可点链接。
          </p>
        </div>

        <p v-if="notice" class="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-900/20 dark:text-amber-300">
          {{ notice }}
        </p>

        <p v-if="formError" class="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {{ formError }}
        </p>

        <div class="flex items-center justify-between gap-3">
          <p v-if="existing" class="text-xs text-muted-foreground">
            首次提交于 {{ existing.submitTime }}
          </p>
          <p v-else class="text-xs text-muted-foreground">
            每个任务只能提交一次，之后可以修改内容
          </p>

          <div class="flex items-center gap-2">
            <RouterLink :to="`/tasks/${taskId}`">
              <Button variant="outline" type="button">取消</Button>
            </RouterLink>
            <Button type="submit" :disabled="submitting">
              <Send class="size-4" />
              {{ submitting ? '提交中…' : existing ? '保存修改' : '提交成果' }}
            </Button>
          </div>
        </div>
      </form>

      <p v-if="existing?.fileUrl && !externalUrl(existing.fileUrl)" class="text-xs text-muted-foreground">
        当前附件：{{ existing.fileUrl }}
      </p>
    </template>
  </div>
</template>
