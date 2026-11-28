import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  createProject as createProjectApi,
  deleteProject as deleteProjectApi,
  fetchProjects,
  updateProject as updateProjectApi,
} from '@/api/project'
import type { Project, ProjectCreatePayload, ProjectUpdatePayload } from '@/api/types'

/**
 * 项目是「无分页的全量列表」，所以整个列表进 store 是合理的：
 * 项目列表 → 任务列表 → 返回，缓存能省一次请求，也不用把筛选状态传来传去。
 */
export const useProjectStore = defineStore('project', () => {
  const list = ref<Project[]>([])
  const loading = ref(false)
  const error = ref('')
  /** 是否成功拉过一次。返回列表页时不再重复请求 */
  const loaded = ref(false)

  const count = computed(() => list.value.length)
  const byId = computed(() => new Map(list.value.map((project) => [project.id, project])))

  /**
   * 后端的 selectAll 没有 ORDER BY，顺序不保证。
   * 前端统一按 id 倒序：新建的项目落在最前面，且刷新前后位置一致。
   */
  function sortInPlace(): void {
    list.value.sort((a, b) => b.id - a.id)
  }

  async function fetchList(force = false): Promise<void> {
    if (loading.value) return
    if (loaded.value && !force) return

    loading.value = true
    error.value = ''
    try {
      list.value = await fetchProjects()
      sortInPlace()
      loaded.value = true
    } catch (e) {
      // 这里不 toast：页面自己要渲染错误态，toast 由调用方决定要不要弹
      error.value = e instanceof Error ? e.message : '项目列表加载失败'
    } finally {
      loading.value = false
    }
  }

  async function create(payload: ProjectCreatePayload): Promise<Project> {
    const created = await createProjectApi(payload)
    list.value = [created, ...list.value]
    sortInPlace()
    return created
  }

  async function update(id: number, payload: ProjectUpdatePayload): Promise<Project> {
    const updated = await updateProjectApi(id, payload)
    const index = list.value.findIndex((project) => project.id === id)
    if (index >= 0) list.value[index] = updated
    else list.value = [updated, ...list.value]
    sortInPlace()
    return updated
  }

  async function remove(id: number): Promise<void> {
    await deleteProjectApi(id)
    list.value = list.value.filter((project) => project.id !== id)
  }

  /** 退出登录时清掉，避免换个账号还看到上一个人的数据 */
  function reset(): void {
    list.value = []
    loaded.value = false
    error.value = ''
  }

  return { list, loading, error, loaded, count, byId, fetchList, create, update, remove, reset }
})
