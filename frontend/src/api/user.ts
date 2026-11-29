import { http } from '@/utils/request'
import type { Role, User, UserCreatePayload, UserUpdatePayload } from './types'

/**
 * 用户列表。
 *
 * 权限不对称，前端要按角色区分：
 * - **管理员**：可查全部，`role` 可选
 * - **教师**：只能查学生。不传 `role` 后端也会强制收窄到 1；
 *   传 2 或 3 直接 403「教师只能查看学生名单」
 *
 * 教师这条放行是成员管理的前提：写成员的接口只给教师，
 * 如果教师看不到学生名单，就没有任何角色能把「把学生拉进项目」做完。
 */
export function fetchUsers(role?: Role): Promise<User[]> {
  // 必须是 { params } 而不是直接 { role }：第二个参数整体是 AxiosRequestConfig，
  // 裸传 { role } 会被当成一个不认识的配置项静默丢掉，请求照发但不带筛选条件
  return http.get<User[]>('/users', role ? { params: { role } } : undefined)
}

/** 新建用户（就是注册口）。缺 username/password/role 后端 400 并指名字段 */
export function createUser(payload: UserCreatePayload): Promise<User> {
  return http.post<User>('/users', payload)
}

/** 部分更新：只传改动的字段，一个都不传后端 400「没有需要更新的字段」 */
export function updateUser(id: number, payload: UserUpdatePayload): Promise<User> {
  return http.put<User>(`/users/${id}`, payload)
}

/**
 * 账号启停。status 用 query 参数而不是请求体——改的是"一个子属性"，
 * 一个整数不值得再定义一个 DTO。
 *
 * 禁用后该账号手里的旧 token 下一次请求即 401（拦截器每次都查库确认 status），
 * 所以「禁用立刻生效」不是前端做出来的，是后端查库查出来的。
 */
export function updateUserStatus(id: number, status: 0 | 1): Promise<User> {
  return http.put<User>(`/users/${id}/status?status=${status}`)
}

/** 逻辑删除：行还在（deleted = 自身 id），各接口查不到，同名可重新注册 */
export function deleteUser(id: number): Promise<null> {
  return http.delete<null>(`/users/${id}`)
}
