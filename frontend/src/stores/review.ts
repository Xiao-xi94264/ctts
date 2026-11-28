import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  createReview as createReviewApi,
  deleteReview as deleteReviewApi,
  fetchReviewById,
  fetchReviews,
  updateReview as updateReviewApi,
} from '@/api/review'
import type { Review, ReviewCreatePayload, ReviewFilter, ReviewUpdatePayload } from '@/api/types'

/**
 * 评审数据。
 *
 * 后端同样按角色收窄：学生→自己提交收到的；教师→自己写的；管理员→全部。
 * 教师工作台直接用 list（他写的/要写的），学生的「我的提交」用 bySubmission 查分数。
 *
 * **这里刻意不 import submissionStore。**
 * 评审成功会连带改掉提交状态（后端同一事务），需要同步；
 * 但如果 review → submission、submission → review 互相引用就成环。
 * 做法与 P1 处理 request ↔ store 一样：由**视图**编排两次调用，
 * 依赖图保持单向。见 ReviewWorkbenchView 的 submitReview()。
 */
export const useReviewStore = defineStore('review', () => {
  const list = ref<Review[]>([])
  const loading = ref(false)
  const error = ref('')
  const loaded = ref(false)

  /** 一个提交只评一次，所以按 submissionId 索引是一对一 */
  const bySubmission = computed<Record<number, Review>>(() => {
    const map: Record<number, Review> = {}
    for (const item of list.value) {
      map[item.submissionId] = item
    }
    return map
  })

  function reviewOfSubmission(submissionId: number): Review | null {
    return bySubmission.value[submissionId] ?? null
  }

  function byId(id: number): Review | null {
    return list.value.find((item) => item.id === id) ?? null
  }

  /** 不传筛选参数时返回角色范围内的全部——学生拿到的就是「我收到的所有评分」 */
  async function fetchList(filter: ReviewFilter = {}, force = false): Promise<void> {
    if (loading.value) return
    const hasFilter = filter.submissionId !== undefined || filter.reviewerId !== undefined
    if (!force && loaded.value && !hasFilter) return

    loading.value = true
    error.value = ''
    try {
      const data = await fetchReviews(filter)
      // 带筛选的请求是「局部查询」，不能覆盖整个缓存，否则 list 会缩水
      if (hasFilter) {
        const merged = new Map(list.value.map((item) => [item.id, item]))
        for (const item of data) merged.set(item.id, item)
        list.value = [...merged.values()]
      } else {
        list.value = data
        loaded.value = true
      }
    } catch (e) {
      error.value = e instanceof Error ? e.message : '评审列表加载失败'
    } finally {
      loading.value = false
    }
  }

  async function fetchOne(id: number): Promise<Review> {
    return fetchReviewById(id)
  }

  /**
   * 新建评审。成功后**后端已把提交状态改成 2**，
   * 调用方要接着调 `submissionStore.applyStatus(submissionId, 2)`。
   */
  async function create(payload: ReviewCreatePayload): Promise<Review> {
    const created = await createReviewApi(payload)
    list.value = [...list.value, created]
    return created
  }

  async function update(id: number, payload: ReviewUpdatePayload): Promise<Review> {
    const updated = await updateReviewApi(id, payload)
    list.value = list.value.map((item) => (item.id === id ? updated : item))
    return updated
  }

  /**
   * 删除评审。后端同事务把提交状态回退为 1。
   * 返回被删的那条，调用方据此拿到 submissionId 去同步提交状态。
   */
  async function remove(id: number): Promise<Review | null> {
    const target = byId(id)
    await deleteReviewApi(id)
    list.value = list.value.filter((item) => item.id !== id)
    return target
  }

  function reset(): void {
    list.value = []
    loading.value = false
    error.value = ''
    loaded.value = false
  }

  return {
    list,
    loading,
    error,
    loaded,
    bySubmission,
    reviewOfSubmission,
    byId,
    fetchList,
    fetchOne,
    create,
    update,
    remove,
    reset,
  }
})
