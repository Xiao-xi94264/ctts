<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { RefreshCw } from 'lucide-vue-next'
import type { ProjectStats } from '@/api/types'
import { useStatsStore } from '@/stores/stats'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Skeleton from '@/components/ui/Skeleton.vue'

const statsStore = useStatsStore()
/**
 * 全部走 storeToRefs：totals / overallSubmitRate / overallAvgScore 都是 computed，
 * 直接解构拿到的是「那一刻的值」，之后统计刷新了页面也不会变。
 * 只有 fetchList 是方法，直接解构。
 */
const { list, loading, error, totals, overallSubmitRate, overallAvgScore } = storeToRefs(statsStore)
const { fetchList } = statsStore

/**
 * 排序方式。默认「按需关注」：提交率低的排前面，还没开始的（null）最前。
 * 按 id 排是给"我就要看刚建的项目"用的。
 */
const sortBy = ref<'attention' | 'id'>('attention')

/** 空值统一走这里：null 不是 0，不能当 0 参与排序，也不能当 0 显示 */
function rateValue(item: ProjectStats): number {
  return item.submitRate === null ? -1 : item.submitRate
}

const sorted = computed(() => {
  const rows = [...list.value]
  if (sortBy.value === 'id') {
    return rows.sort((a, b) => a.projectId - b.projectId)
  }
  return rows.sort((a, b) => rateValue(a) - rateValue(b))
})

const hasNullRate = computed(() => list.value.some((item) => item.submitRate === null))

/* ------------------------------ 展示格式化 ------------------------------ */

/** null → '—'。直接 `${null}` 会得到字符串 "null"，所以必须显式判 */
function pct(value: number | null): string {
  if (value === null) return '—'
  return `${Math.round(value * 100)}%`
}

function score(value: number | null): string {
  if (value === null) return '—'
  return value.toFixed(1)
}

/** 进度条宽度。夹到 0～100，浮点误差或异常数据都不会把条撑出卡片 */
function barWidth(value: number | null): string {
  if (value === null) return '0%'
  return `${Math.min(100, Math.max(0, value * 100))}%`
}

type Tone = 'none' | 'low' | 'mid' | 'high'

function rateTone(value: number | null): Tone {
  if (value === null) return 'none'
  if (value >= 0.85) return 'high'
  if (value >= 0.5) return 'mid'
  return 'low'
}

const BAR_TONE: Record<Tone, string> = {
  none: 'bg-muted-foreground/30',
  low: 'bg-red-500',
  mid: 'bg-amber-500',
  high: 'bg-emerald-500',
}

const BADGE_TONE: Record<Tone, 'muted' | 'danger' | 'warning' | 'success'> = {
  none: 'muted',
  low: 'danger',
  mid: 'warning',
  high: 'success',
}

function rateLabel(value: number | null): string {
  if (value === null) return '暂无提交率'
  if (value >= 0.85) return '进展良好'
  if (value >= 0.5) return '需要跟进'
  return '明显滞后'
}

/* ------------------------------ 环形（平均分） ------------------------------ */

const RING_RADIUS = 18
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

/**
 * 平均分环形按满分 100 画。
 *
 * 口径说明：`avgScore` 是各任务原始分的算术平均，后端不告诉前端每个任务的 totalScore，
 * 所以这里只能按 100 归一。项目内任务满分不一致时，这个环只是近似——数值本身仍然准确。
 */
function ringDash(value: number | null): string {
  if (value === null) return `0 ${RING_CIRCUMFERENCE}`
  const ratio = Math.min(1, Math.max(0, value / 100))
  return `${RING_CIRCUMFERENCE * ratio} ${RING_CIRCUMFERENCE}`
}

/**
 * 无评审时整个弧线 circle 都不渲染，而不是画一段 0 长度的弧：
 * `stroke-dasharray="0 n"` 配 `stroke-linecap="round"` 会在起点画出一个孤立的圆点，
 * 看起来像页面坏了（截图检查时发现的）。
 */
const hasScore = (item: ProjectStats): boolean => item.avgScore !== null

function reload(): void {
  void fetchList(true)
}

onMounted(() => {
  void fetchList()
})
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-5">
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold tracking-tight">统计看板</h1>
        <p class="mt-1 text-xs text-muted-foreground">
          提交率 = 提交份数 ÷（成员数 × 任务数）。分子按「同一学生对同一任务」去重，否则重复提交会让比率超过 100%
        </p>
      </div>
      <Button variant="outline" size="sm" :disabled="loading" @click="reload">
        <RefreshCw class="size-3.5" :class="loading ? 'animate-spin' : ''" />
        刷新
      </Button>
    </header>

    <!-- 汇总：与下面的卡片用同一批数据算出来，不额外请求接口 -->
    <section v-if="!loading && !error && list.length > 0" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div class="rounded-lg border bg-card p-4">
        <p class="text-xs text-muted-foreground">项目 / 任务</p>
        <p class="mt-1 text-2xl font-semibold tabular-nums">
          {{ totals.projectCount }} <span class="text-sm font-normal text-muted-foreground">/ {{ totals.taskCount }}</span>
        </p>
      </div>
      <div class="rounded-lg border bg-card p-4">
        <p class="text-xs text-muted-foreground">成员总数</p>
        <p class="mt-1 text-2xl font-semibold tabular-nums">{{ totals.memberCount }}</p>
      </div>
      <div class="rounded-lg border bg-card p-4">
        <p class="text-xs text-muted-foreground">总体提交率</p>
        <!-- 分母为 0 时是 null：显示破折号，不显示 0% 也不显示 NaN% -->
        <p class="mt-1 text-2xl font-semibold tabular-nums">{{ pct(overallSubmitRate) }}</p>
        <p class="text-xs text-muted-foreground">
          {{ totals.submissionCount }} 条提交 / {{ totals.reviewedCount }} 条已评审
        </p>
      </div>
      <div class="rounded-lg border bg-card p-4">
        <p class="text-xs text-muted-foreground">加权平均分</p>
        <p class="mt-1 text-2xl font-semibold tabular-nums">{{ score(overallAvgScore) }}</p>
        <p class="text-xs text-muted-foreground">按各项目已评审条数加权</p>
      </div>
    </section>

    <div class="flex items-center justify-between gap-2">
      <p class="text-xs text-muted-foreground">
        <template v-if="hasNullRate">
          提交率显示「—」表示该项目缺成员或缺任务，分母为 0，<span class="font-medium text-foreground">不是 0%</span>
        </template>
      </p>
      <div class="flex rounded-md border p-0.5 text-xs">
        <button
          type="button"
          class="rounded px-2 py-1 transition-colors"
          :class="sortBy === 'attention' ? 'bg-accent font-medium' : 'text-muted-foreground'"
          @click="sortBy = 'attention'"
        >
          按需关注
        </button>
        <button
          type="button"
          class="rounded px-2 py-1 transition-colors"
          :class="sortBy === 'id' ? 'bg-accent font-medium' : 'text-muted-foreground'"
          @click="sortBy = 'id'"
        >
          按项目号
        </button>
      </div>
    </div>

    <!-- 四态：加载 -->
    <div v-if="loading" class="grid gap-3 md:grid-cols-2">
      <Skeleton v-for="i in 4" :key="i" class="h-44" />
    </div>

    <!-- 四态：出错 -->
    <div v-else-if="error" class="rounded-lg border border-destructive/30 bg-destructive/5 p-5">
      <p class="text-sm font-medium text-destructive">统计数据加载失败</p>
      <p class="mt-1 text-xs text-muted-foreground">{{ error }}</p>
      <Button variant="outline" size="sm" class="mt-3" @click="reload">重试</Button>
    </div>

    <!-- 四态：空 -->
    <EmptyState
      v-else-if="list.length === 0"
      title="还没有可统计的项目"
      description="先创建项目并下发任务，这里才会出现数据"
    />

    <!-- 四态：有数据 -->
    <div v-else class="grid gap-3 md:grid-cols-2">
      <article v-for="item in sorted" :key="item.projectId" class="rounded-lg border bg-card p-4">
        <div class="flex items-start justify-between gap-2">
          <h2 class="min-w-0 truncate text-sm font-medium" :title="item.projectTitle">
            {{ item.projectTitle }}
          </h2>
          <Badge :variant="BADGE_TONE[rateTone(item.submitRate)]" class="shrink-0">
            {{ rateLabel(item.submitRate) }}
          </Badge>
        </div>

        <div class="mt-3 grid grid-cols-4 gap-2 text-center">
          <div>
            <p class="text-lg font-semibold tabular-nums">{{ item.taskCount }}</p>
            <p class="text-xs text-muted-foreground">任务</p>
          </div>
          <div>
            <p class="text-lg font-semibold tabular-nums">{{ item.memberCount }}</p>
            <p class="text-xs text-muted-foreground">成员</p>
          </div>
          <div>
            <p class="text-lg font-semibold tabular-nums">{{ item.submittedPairCount }}</p>
            <p class="text-xs text-muted-foreground">已交份数</p>
          </div>
          <div>
            <p class="text-lg font-semibold tabular-nums">{{ item.expectedCount }}</p>
            <p class="text-xs text-muted-foreground">应交份数</p>
          </div>
        </div>

        <div class="mt-4 flex items-center gap-4">
          <div class="min-w-0 flex-1">
            <div class="flex items-baseline justify-between text-xs">
              <span class="text-muted-foreground">提交率</span>
              <span class="tabular-nums font-medium">{{ pct(item.submitRate) }}</span>
            </div>
            <!-- 进度条就是两个 div：不用图表库的理由见 docs/08 6.4 -->
            <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
              <div
                class="h-full rounded-full transition-all duration-300"
                :class="BAR_TONE[rateTone(item.submitRate)]"
                :style="{ width: barWidth(item.submitRate) }"
              />
            </div>
            <p class="mt-1.5 text-xs text-muted-foreground">
              {{ item.submissionCount }} 条提交 · {{ item.reviewedCount }} 条已评审
            </p>
          </div>

          <!-- 平均分环形：12 行 SVG，不上图表库 -->
          <div class="relative size-16 shrink-0">
            <svg viewBox="0 0 44 44" class="size-16 -rotate-90">
              <circle cx="22" cy="22" :r="RING_RADIUS" fill="none" stroke-width="4" class="stroke-muted" />
              <circle
                v-if="hasScore(item)"
                cx="22"
                cy="22"
                :r="RING_RADIUS"
                fill="none"
                stroke-width="4"
                stroke-linecap="round"
                :stroke-dasharray="ringDash(item.avgScore)"
                class="stroke-primary transition-all duration-300"
              />
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center">
              <span class="text-sm font-semibold tabular-nums">{{ score(item.avgScore) }}</span>
              <span class="text-[10px] text-muted-foreground">平均分</span>
            </div>
          </div>
        </div>
      </article>
    </div>

    <p class="text-xs text-muted-foreground">
      口径：平均分是各任务原始分的算术平均，环形按满分 100 归一显示；项目内任务满分不一致时环仅作近似。
    </p>
  </div>
</template>
