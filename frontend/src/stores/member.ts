import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  addProjectMember,
  fetchProjectMembers,
  removeProjectMember,
} from '@/api/project'
import { fetchUsers } from '@/api/user'
import type { ProjectMember, User } from '@/api/types'

/**
 * 成员管理需要的两份数据，来源不同、权限也不同：
 *
 * | 数据 | 接口 | 角色 |
 * |---|---|---|
 * | 候选池（全部学生） | `GET /users?role=1` | 管理员全部 / 教师仅学生 |
 * | 已加入（本项目成员） | `GET /projects/{id}/members` | 任意登录 |
 *
 * 两者分开缓存：学生名单全局一份，成员列表按 projectId 各一份。
 */
export const useMemberStore = defineStore('member', () => {
  /* -------------------------- 候选池：全部学生 -------------------------- */

  const students = ref<User[]>([])
  const studentsLoaded = ref(false)
  const studentsLoading = ref(false)
  const studentsError = ref('')

  /**
   * 学生名单在一个会话内几乎不变，加载过就不再请求。
   * force 只在「刚建完新学生」这种场景才需要。
   */
  async function fetchStudents(force = false): Promise<void> {
    if (studentsLoading.value) return
    if (studentsLoaded.value && !force) return

    studentsLoading.value = true
    studentsError.value = ''
    try {
      students.value = await fetchUsers(1)
      studentsLoaded.value = true
    } catch (e) {
      // 403 会走到这里：学生角色调这个接口就是没权限，
      // 页面据此渲染错误态，而不是渲染一个空池子说"还没有学生"
      studentsError.value = e instanceof Error ? e.message : '学生名单加载失败'
    } finally {
      studentsLoading.value = false
    }
  }

  /* ------------------------ 已加入：按项目缓存 ------------------------ */

  const membersByProject = ref<Record<number, ProjectMember[]>>({})
  const loadingProjectId = ref<number | null>(null)
  const membersError = ref('')

  /** 只表示"这个项目的成员列表已经在手里"，与"成员数为 0"是两件事 */
  const loadedProjectIds = ref<Set<number>>(new Set())

  function membersOf(projectId: number): ProjectMember[] {
    return membersByProject.value[projectId] ?? []
  }

  function isLoaded(projectId: number): boolean {
    return loadedProjectIds.value.has(projectId)
  }

  async function fetchMembers(projectId: number, force = false): Promise<void> {
    if (loadingProjectId.value === projectId) return
    if (isLoaded(projectId) && !force) return

    loadingProjectId.value = projectId
    membersError.value = ''
    try {
      membersByProject.value[projectId] = await fetchProjectMembers(projectId)
      // Set 是浅响应式的：原地 add 不会触发依赖，必须换一个新 Set
      loadedProjectIds.value = new Set(loadedProjectIds.value).add(projectId)
    } catch (e) {
      membersError.value = e instanceof Error ? e.message : '项目成员加载失败'
      throw e
    } finally {
      loadingProjectId.value = null
    }
  }

  /**
   * 加入成员。
   * 不在这里做"是否已存在"的判断——那是后端的活（`uk_member_project_user` + 先查后插）。
   * 前端只负责把后端的 400 原文交给用户看。
   */
  async function add(projectId: number, userId: number): Promise<ProjectMember> {
    const created = await addProjectMember(projectId, { userId })
    const current = membersByProject.value[projectId] ?? []
    membersByProject.value[projectId] = [...current, created]
    return created
  }

  async function remove(projectId: number, userId: number): Promise<void> {
    await removeProjectMember(projectId, userId)
    const current = membersByProject.value[projectId] ?? []
    membersByProject.value[projectId] = current.filter((member) => member.userId !== userId)
  }

  /** 项目成员数，统计页之外的轻量读取点（例如项目卡片上的角标） */
  function countOf(projectId: number): number {
    return membersOf(projectId).length
  }

  function reset(): void {
    students.value = []
    studentsLoaded.value = false
    studentsError.value = ''
    membersByProject.value = {}
    loadedProjectIds.value = new Set()
    membersError.value = ''
    loadingProjectId.value = null
  }

  const studentCount = computed(() => students.value.length)

  return {
    students,
    studentsLoading,
    studentsError,
    studentsLoaded,
    studentCount,
    fetchStudents,

    membersByProject,
    loadingProjectId,
    membersError,
    membersOf,
    isLoaded,
    fetchMembers,
    add,
    remove,
    countOf,
    reset,
  }
})
