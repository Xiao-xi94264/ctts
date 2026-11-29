import { http } from '@/utils/request'
import type { ProjectStats } from './types'

/**
 * 按项目统计。
 *
 * 任意登录角色可读，但字段的空值语义要小心：
 * `submitRate` 与 `avgScore` 在"没有分母 / 没有评审"时返回 **null 而不是 0**。
 * 直接把 null 丢进 `Math.round(x * 100)` 会得到 NaN，渲染成 `NaN%`；
 * 丢进 `style="width: ${x}%"` 会得到非法样式。调用方必须先判 null。
 */
export function fetchProjectStats(): Promise<ProjectStats[]> {
  return http.get<ProjectStats[]>('/stats/projects')
}
