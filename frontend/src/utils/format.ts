import type { Role } from '@/api/types'

const ROLE_NAME: Record<Role, string> = {
  1: '学生',
  2: '教师',
  3: '管理员',
}

/** 数字角色 → 中文名。参数收 number 是为了能直接吃 store 里的 computed 值 */
export function roleName(role: number): string {
  return ROLE_NAME[role as Role] ?? '未知角色'
}

/** 账号状态：1 启用 / 0 禁用 */
export function userStatusText(status: 0 | 1): string {
  return status === 1 ? '启用' : '禁用'
}
