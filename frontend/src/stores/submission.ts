import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  createSubmission as createSubmissionApi,
  deleteSubmission as deleteSubmissionApi,
  fetchSubmissionById,
  fetchSubmissions,
  updateSubmission as updateSubmissionApi,
} from '@/api/submission'
import type { Submission, SubmissionCreatePayload, SubmissionStatus, SubmissionUpdatePayload } from '@/api/types'
import { useUserStore } from '@/stores/user'

/**
 * 提交数据。
 *
 * `list` 是**后端按角色收窄后的原样结果**，三个角色三种数据集：
 * 学生→自己交的；教师→自己项目下的；管理员→全部。
 * 所以不要把它叫做 `mine`——教师页面读的也是这个 list。
 *
 * 「我的提交」用 getter `mine` 从 list 里再筛一次 userId，语义清楚且不用第二次请求。
 */
export const useSubmissionStore = defineStore('submission', () => {
  const userStore = useUserStore()

  const list = ref<Submission[]>([])
  const loading = ref(false)
  const error = ref('')
  const loaded = ref(false)

  /** 只属于当前登录用户的提交 */
  const mine = computed(() =>
    list.value.filter((item) => item.userId === userStore.userInfo?.id),
  )

  /**
   * 我的提交按 taskId 索引。
   * 一个任务只能交一份（后端唯一约束），所以这里天然是一对一，
   * 任务详情页可以直接 `byTask[taskId]` 判断「交过没有」。
   */
  const byTask = computed<Record<number, Submission>>(() => {
    const map: Record<number, Submission> = {}
    for (const item of mine.value) {
      map[item.taskId] = item
    }
    return map
  })

  function submissionOfTask(taskId: number): Submission | null {
    return byTask.value[taskId] ?? null
  }

  function byId(id: number): Submission | null {
    return list.value.find((item) => item.id === id) ?? null
  }

  async function fetchList(force = false): Promise<void> {
    if (loading.value) return
    if (!force && loaded.value) return

    loading.value = true
    error.value = ''
    try {
      list.value = await fetchSubmissions()
      loaded.value = true
    } catch (e) {
      error.value = e instanceof Error ? e.message : '提交列表加载失败'
    } finally {
      loading.value = false
    }
  }

  async function fetchOne(id: number): Promise<Submission> {
    return fetchSubmissionById(id)
  }

  /**
   * 把一条提交放回缓存（有则替换，无则追加）。
   * 用于「本地不知道已提交、POST 被 400 拦下后按提示里的 id 拉回来」这条路径——
   * 只 fetchOne 不写回缓存的话，页面的 `existing` 仍然是空，表单还以为自己在新建。
   */
  function remember(submission: Submission): void {
    const exists = list.value.some((item) => item.id === submission.id)
    list.value = exists
      ? list.value.map((item) => (item.id === submission.id ? submission : item))
      : [...list.value, submission]
  }

  async function submit(payload: SubmissionCreatePayload): Promise<Submission> {
    const created = await createSubmissionApi(payload)
    remember(created)
    return created
  }

  async function update(id: number, payload: SubmissionUpdatePayload): Promise<Submission> {
    const updated = await updateSubmissionApi(id, payload)
    remember(updated)
    return updated
  }

  async function remove(id: number): Promise<void> {
    await deleteSubmissionApi(id)
    list.value = list.value.filter((item) => item.id !== id)
  }

  /**
   * 同步「提交状态」这一列。
   *
   * 后端在评审的新增/删除里用同一个事务改了 `task_submission.status`，
   * 前端这份 list 就是它的镜像。**只能跟随后端的结果，不能自己推断**：
   * 比如「有评分就应该是 2」在并发下会算错，而接口返回的才是事实。
   *
   * 放在 store 里做，是因为列表、详情、工作台三处都要看到同一个值。
   */
  function applyStatus(submissionId: number, status: SubmissionStatus): void {
    const target = list.value.find((item) => item.id === submissionId)
    if (target) target.status = status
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
    mine,
    byTask,
    submissionOfTask,
    byId,
    fetchList,
    fetchOne,
    remember,
    submit,
    update,
    remove,
    applyStatus,
    reset,
  }
})
