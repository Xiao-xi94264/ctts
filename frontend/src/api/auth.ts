import { http } from '@/utils/request'
import type { LoginPayload, LoginResult, User } from './types'

/** 登录：全项目唯一免鉴权的接口 */
export function login(payload: LoginPayload): Promise<LoginResult> {
  return http.post<LoginResult>('/users/login', payload)
}

/**
 * 查用户详情。
 * 后端限制：非管理员只能查自己（查别人 403）。
 * 所以 store 刷新用户信息时，用的是自己登录返回的 id。
 */
export function fetchUserById(id: number): Promise<User> {
  return http.get<User>(`/users/${id}`)
}
