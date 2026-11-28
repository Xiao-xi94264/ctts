import { ref } from 'vue'
import { defineStore } from 'pinia'
import {
  createTask as createTaskApi,
  deleteTask as deleteTaskApi,
  fetchTaskById,
  fetchTaskPage,
  updateTask as updateTaskApi,
} from '@/api/task'
import type { Task, TaskCreatePayload, TaskUpdatePayload } from '@/api/types'

/**
 * 用 0 表示「全部项目」那一份列表。
 * 路由上是 /tasks（全局）与 /projects/:id/tasks（单个项目），
 * 两者共用一套分页逻辑，只是 query 里带不带 projectId。
 */
export const ALL_PROJECTS = 0

export interface TaskPageState {
  list: Task[]
  total: number
  page: number
  pageSize: number
  loading: boolean
  error: string
  loaded: boolean
}

function emptyState(): TaskPageState {
  return { list: [], total: 0, page: 1, pageSize: 10, loading: false, error: '', loaded: false }
}

/**
 * 任务列表按 projectId 分开存。
 * 不用扁平数组：同一个用户会从项目 A 进任务页、返回、再进项目 B，
 * 扁平数组会让两份列表互相覆盖，页码也会串。
 */
export const useTaskStore = defineStore('task', () => {
  const byProject = ref<Record<number, TaskPageState>>({})

  /** 取某个项目的分页状态，没有就建一份（幂等，可以在 computed 里安全调用） */
  function stateOf(projectId: number): TaskPageState {
    if (!byProject.value[projectId]) {
      byProject.value[projectId] = emptyState()
    }
    return byProject.value[projectId]
  }

  async function fetchPage(projectId: number, page = 1, pageSize = 10, force = false): Promise<void> {
    const state = stateOf(projectId)
    if (state.loading) return
    // 同一页已经拉过就不重复请求；翻页、换 projectId 自然不命中
    if (!force && state.loaded && state.page === page && state.pageSize === pageSize) return

    state.loading = true
    state.error = ''
    try {
      const data = await fetchTaskPage({
        page,
        pageSize,
        projectId: projectId === ALL_PROJECTS ? undefined : projectId,
      })
      state.list = data.list
      state.total = data.total
      // 用后端回的 page/pageSize，不用入参：pageSize 超 100 时后端会裁，返回值才是真的
      state.page = data.page
      state.pageSize = data.pageSize
      state.loaded = true
    } catch (e) {
      state.error = e instanceof Error ? e.message : '任务列表加载失败'
    } finally {
      state.loading = false
    }
  }

  function totalPagesOf(projectId: number): number {
    const state = stateOf(projectId)
    return Math.max(1, Math.ceil(state.total / state.pageSize))
  }

  /**
   * 让缓存失效。
   * 增删改之后**不手工往 list 里塞数据**：分页列表里「塞进去」要考虑
   * 当前页是否已满、是否该跳到最后一页，很容易和服务端不一致。
   * 统一由视图重新 fetchPage 一次，省事且不会错。
   */
  function invalidate(projectId?: number): void {
    const targets = projectId === undefined ? Object.values(byProject.value) : [stateOf(projectId), stateOf(ALL_PROJECTS)]
    for (const state of targets) {
      state.loaded = false
    }
  }

  async function fetchOne(id: number): Promise<Task> {
    return fetchTaskById(id)
  }

  async function create(payload: TaskCreatePayload): Promise<Task> {
    const created = await createTaskApi(payload)
    invalidate(payload.projectId)
    return created
  }

  async function update(id: number, payload: TaskUpdatePayload): Promise<Task> {
    const updated = await updateTaskApi(id, payload)
    invalidate()
    return updated
  }

  async function remove(id: number, projectId: number): Promise<void> {
    await deleteTaskApi(id)
    invalidate(projectId)
  }

  function reset(): void {
    byProject.value = {}
  }

  return {
    byProject,
    stateOf,
    totalPagesOf,
    fetchPage,
    fetchOne,
    create,
    update,
    remove,
    invalidate,
    reset,
  }
})
