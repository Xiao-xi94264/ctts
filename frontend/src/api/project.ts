import { http } from '@/utils/request'
import type {
  Project,
  ProjectCreatePayload,
  ProjectMember,
  ProjectUpdatePayload,
} from './types'

/**
 * 项目列表：无筛选、无分页，一次返回全部。
 * 所以「按标题搜索」只能在前端做（`ProjectListView` 里用 computed 过滤）。
 */
export function fetchProjects(): Promise<Project[]> {
  return http.get<Project[]>('/projects')
}

export function fetchProjectById(id: number): Promise<Project> {
  return http.get<Project>(`/projects/${id}`)
}

/** 建项目：只传 title/startDate/endDate，teacherId 由后端用 token 覆盖 */
export function createProject(payload: ProjectCreatePayload): Promise<Project> {
  return http.post<Project>('/projects', payload)
}

/** 部分更新：只传改动的字段 */
export function updateProject(id: number, payload: ProjectUpdatePayload): Promise<Project> {
  return http.put<Project>(`/projects/${id}`, payload)
}

/**
 * 逻辑删除。项目下还有任务时后端返回
 * `400 项目下还有 N 个任务，不能删除；请先删除任务`。
 */
export function deleteProject(id: number): Promise<null> {
  return http.delete<null>(`/projects/${id}`)
}

export function fetchProjectMembers(projectId: number): Promise<ProjectMember[]> {
  return http.get<ProjectMember[]>(`/projects/${projectId}/members`)
}
