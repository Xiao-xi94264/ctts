<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { ArrowLeft, CalendarClock, ExternalLink, FileText, Lock, Star, User } from 'lucide-vue-next'
import type { Review, Submission, Task } from '@/api/types'
import { useReviewStore } from '@/stores/review'
import { useSubmissionStore } from '@/stores/submission'
import { useTaskStore } from '@/stores/task'
import { externalUrl } from '@/utils/format'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Skeleton from '@/components/ui/Skeleton.vue'

const route = useRoute()
const reviewStore = useReviewStore()
const submissionStore = useSubmissionStore()
const taskStore = useTaskStore()

const reviewId = computed(() => Number(route.params.id))

const review = ref<Review | null>(null)
const submission = ref<Submission | null>(null)
const task = ref<Task | null>(null)

const loading = ref(true)
const error = ref('')
const forbidden = ref(false)
const notFound = ref(false)

/**
 * 三段请求是链式的（评审 → 提交 → 任务），必须按顺序。
 * 但每一段都可能单独失败：
 * - 评审本身 403/404：整页就是没权限/不存在
 * - 提交取不到：评审照样能显示（分数是真的），只是看不到原文
 */
async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  forbidden.value = false
  notFound.value = false
  review.value = null
  submission.value = null
  task.value = null

  try {
    review.value = await reviewStore.fetchOne(reviewId.value)
  } catch (e) {
    const status = e && typeof e === 'object' && 'status' in e ? (e as { status?: number }).status : undefined
    if (status === 404) notFound.value = true
    else if (status === 403) forbidden.value = true
    else error.value = e instanceof Error ? e.message : '评审加载失败'
    loading.value = false
    return
  }

  try {
    submission.value = await submissionStore.fetchOne(review.value.submissionId)
    task.value = await taskStore.fetchOne(submission.value.taskId)
  } catch {
    // 提交或任务取不到不影响分数本身，页面上留一句说明即可
  } finally {
    loading.value = false
  }
}

watch(reviewId, () => void load(), { immediate: true })

const maxScore = computed(() => task.value?.totalScore ?? null)
</script>

<template>
  <div class="mx-auto max-w-2xl space-y-5">
    <RouterLink
      to="/submissions"
      class="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft class="size-3.5" />
      返回
    </RouterLink>

    <div v-if="loading" class="space-y-3">
      <Skeleton class="h-7 w-1/3" />
      <Skeleton class="h-40" />
    </div>

    <div v-else-if="notFound" class="rounded-lg border bg-card p-8 text-center">
      <p class="text-sm font-medium">评审记录不存在</p>
      <p class="mt-1 text-xs text-muted-foreground">它可能已被教师删除，或对应的提交被撤回了</p>
    </div>

    <div v-else-if="forbidden" class="rounded-lg border bg-card p-8 text-center">
      <Lock class="mx-auto mb-2 size-7 text-muted-foreground" />
      <p class="text-sm font-medium">无权查看这条评审</p>
      <p class="mt-1 text-xs text-muted-foreground">
        学生只能看自己提交收到的评审，教师只能看自己写的评审
      </p>
    </div>

    <div v-else-if="error" class="rounded-lg border border-destructive/30 bg-destructive/5 p-5">
      <p class="text-sm font-medium text-destructive">加载失败</p>
      <p class="mt-1 text-xs text-muted-foreground">{{ error }}</p>
      <Button variant="outline" size="sm" class="mt-3" @click="load">重试</Button>
    </div>

    <template v-else-if="review">
      <header class="space-y-2">
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="text-xl font-semibold tracking-tight">
            {{ task ? task.title : `提交 #${review.submissionId}` }}
          </h1>
          <Badge variant="success">已评审</Badge>
        </div>
        <div class="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span class="inline-flex items-center gap-1">
            <CalendarClock class="size-3" />
            {{ review.reviewTime }}
          </span>
          <span class="inline-flex items-center gap-1">
            <User class="size-3" />
            评审人 #{{ review.reviewerId }}
          </span>
        </div>
      </header>

      <section class="rounded-lg border bg-card p-5">
        <p class="text-xs text-muted-foreground">得分</p>
        <p class="mt-1 text-3xl font-semibold tracking-tight">
          {{ review.score }}
          <span v-if="maxScore" class="text-sm font-normal text-muted-foreground">/ {{ maxScore }}</span>
        </p>

        <div class="mt-4 border-t pt-3">
          <p class="text-xs text-muted-foreground">评语</p>
          <p class="mt-1 whitespace-pre-wrap text-sm leading-relaxed">
            {{ review.comment || '教师没有写评语。' }}
          </p>
        </div>
      </section>

      <section v-if="submission" class="rounded-lg border bg-card p-5">
        <h2 class="text-sm font-medium">我的提交</h2>
        <p class="mt-1 text-xs text-muted-foreground">提交于 {{ submission.submitTime }}</p>

        <p
          v-if="submission.content"
          class="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed"
        >{{ submission.content }}</p>
        <p v-else class="mt-3 text-xs text-muted-foreground">（没有文字内容，只交了附件）</p>

        <a
          v-if="externalUrl(submission.fileUrl)"
          :href="externalUrl(submission.fileUrl) ?? '#'"
          target="_blank"
          rel="noopener noreferrer"
          class="mt-3 inline-flex items-center gap-1 text-xs text-primary hover:underline"
        >
          <ExternalLink class="size-3" />
          {{ submission.fileUrl }}
        </a>
        <p v-else-if="submission.fileUrl" class="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground">
          <FileText class="size-3" />
          {{ submission.fileUrl }}
        </p>
      </section>

      <p v-else class="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
        <Star class="mr-1 inline size-3" />
        对应的提交已不可见（可能被撤回），只有评分记录仍可查看。
      </p>
    </template>
  </div>
</template>
