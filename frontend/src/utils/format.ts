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

/** 项目状态：1 进行中 / 0 已归档 */
export function projectStatusText(status: 0 | 1): string {
  return status === 1 ? '进行中' : '已归档'
}

/**
 * 手写解析 'yyyy-MM-dd HH:mm:ss'。
 * 不直接 new Date(str)：带空格的时间串在不同引擎里解析行为不一致，
 * iOS Safari 会直接 NaN。
 */
export function parseBackendDateTime(value: string): Date | null {
  const matched = value.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/)
  if (!matched) return null
  const [, y, mo, d, h, mi, s] = matched
  return new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s ?? 0))
}

/**
 * datetime-local 的输出 `2026-05-01T18:00` → 后端只认的 `2026-05-01 18:00:00`。
 * 这是 D3 的坑：传 T 会 400「请求体格式错误」，因为全局 Jackson 配置只认这种格式。
 */
export function toBackendDateTime(local: string): string {
  if (!local) return ''
  const normalized = local.replace('T', ' ')
  return normalized.length === 16 ? `${normalized}:00` : normalized
}

/** 反向：后端的空格格式 → datetime-local 需要的 T 格式 */
export function toLocalInput(backend: string): string {
  if (!backend) return ''
  return backend.replace(' ', 'T').slice(0, 16)
}

export type DeadlineTone = 'overdue' | 'soon' | 'normal'

/**
 * 截止时间的展示态。
 * 用「剩几天」而不是直接甩一个时间串：任务列表里扫一眼就知道哪些要赶。
 */
export function deadlineState(deadline: string, now = new Date()): { text: string; tone: DeadlineTone } {
  const target = parseBackendDateTime(deadline)
  if (!target) return { text: deadline, tone: 'normal' }

  // 按自然日比较，避免「今天 23:00 截止」被算成剩 0.9 天
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate())
  const days = Math.round((startOfTarget.getTime() - startOfToday.getTime()) / 86_400_000)

  if (days < 0) return { text: '已截止', tone: 'overdue' }
  if (days === 0) return { text: '今天截止', tone: 'soon' }
  if (days <= 3) return { text: `剩 ${days} 天`, tone: 'soon' }
  return { text: `剩 ${days} 天`, tone: 'normal' }
}

/** 'yyyy-MM-dd' → 'MM-DD'，卡片上省一点横向空间 */
export function shortDate(date: string): string {
  return date?.length === 10 ? date.slice(5) : date
}
