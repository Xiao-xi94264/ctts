import { http } from '@/utils/request'
import type { PageVO, Task, TaskCreatePayload, TaskUpdatePayload } from './types'

export interface TaskPageQuery {
  page: number
  pageSize: number
  /** 不传 = 全部项目。后端用动态 SQL 的 `<if>` 决定要不要拼这个条件 */
  projectId?: number
}

/**
 * 分页查询。
 * 用 `/tasks/page` 而不是 `/tasks`：后者一次返回全量，翻页与 total 都拿不到。
 */
export function fetchTaskPage(query: TaskPageQuery): Promise<PageVO<Task>> {
  return http.get<PageVO<Task>>('/tasks/page', { params: query })
}

export function fetchTaskById(id: number): Promise<Task> {
  return http.get<Task>(`/tasks/${id}`)
}

export function createTask(payload: TaskCreatePayload): Promise<Task> {
  return http.post<Task>('/tasks', payload)
}

export function updateTask(id: number, payload: TaskUpdatePayload): Promise<Task> {
  return http.put<Task>(`/tasks/${id}`, payload)
}

/** 任务下还有提交时返回 `400 任务下还有 N 个提交，不能删除` */
export function deleteTask(id: number): Promise<null> {
  return http.delete<null>(`/tasks/${id}`)
}
