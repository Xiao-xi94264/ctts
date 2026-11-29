import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { fetchProjectStats } from '@/api/stats'
import type { ProjectStats } from '@/api/types'

/**
 * 统计看板的数据。
 *
 * 这里的列表**不在前端排序**：后端按 projectId 返回，页面按「先有问题、后有数据」的
 * 顺序自己排更合适（提交率低的排前面比按 id 排有用），所以排序逻辑留在视图里。
 */
export const useStatsStore = defineStore('stats', () => {
  const list = ref<ProjectStats[]>([])
  const loading = ref(false)
  const error = ref('')
  const loaded = ref(false)

  async function fetchList(force = false): Promise<void> {
    if (loading.value) return
    if (loaded.value && !force) return

    loading.value = true
    error.value = ''
    try {
      list.value = await fetchProjectStats()
      loaded.value = true
    } catch (e) {
      error.value = e instanceof Error ? e.message : '统计数据加载失败'
    } finally {
      loading.value = false
    }
  }

  /* ------------------------------ 汇总 ------------------------------ */

  /** 全局提交率 = 总提交份数 / 总应交份数。分母为 0 时是 null，不是 0 */
  const overallSubmitRate = computed<number | null>(() => {
    const expected = list.value.reduce((sum, item) => sum + item.expectedCount, 0)
    if (expected === 0) return null
    const submitted = list.value.reduce((sum, item) => sum + item.submittedPairCount, 0)
    return submitted / expected
  })

  /**
   * 全局平均分。
   * 不取各项目 avgScore 的算术平均——那会让"只有 1 份评审的项目"和"有 100 份的项目"等权。
   * 真正的加权需要每项目的评审份数，后端没返回，所以这里只做"已评审条数加权"的近似：
   * 用 reviewedCount 当权重，无评审的项目不参与。
   */
  const overallAvgScore = computed<number | null>(() => {
    const weighted = list.value.filter((item) => item.avgScore !== null && item.reviewedCount > 0)
    if (weighted.length === 0) return null
    const totalReviews = weighted.reduce((sum, item) => sum + item.reviewedCount, 0)
    if (totalReviews === 0) return null
    const sum = weighted.reduce((acc, item) => acc + (item.avgScore ?? 0) * item.reviewedCount, 0)
    return sum / totalReviews
  })

  const totals = computed(() => ({
    projectCount: list.value.length,
    taskCount: list.value.reduce((sum, item) => sum + item.taskCount, 0),
    memberCount: list.value.reduce((sum, item) => sum + item.memberCount, 0),
    submissionCount: list.value.reduce((sum, item) => sum + item.submissionCount, 0),
    reviewedCount: list.value.reduce((sum, item) => sum + item.reviewedCount, 0),
  }))

  function reset(): void {
    list.value = []
    loaded.value = false
    error.value = ''
  }

  return {
    list,
    loading,
    error,
    loaded,
    fetchList,
    totals,
    overallSubmitRate,
    overallAvgScore,
    reset,
  }
})
