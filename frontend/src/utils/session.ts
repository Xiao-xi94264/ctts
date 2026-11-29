import type { Pinia } from 'pinia'
import { useProjectStore } from '@/stores/project'
import { useTaskStore } from '@/stores/task'
import { useSubmissionStore } from '@/stores/submission'
import { useReviewStore } from '@/stores/review'
import { useMemberStore } from '@/stores/member'
import { useStatsStore } from '@/stores/stats'

/**
 * 清空所有「按登录人变化」的业务缓存。
 *
 * 调用点有两处，必须同时清：
 *   1. 用户主动退出登录（AppHeader）
 *   2. 401 被踢下线（main.ts 监听 UNAUTHORIZED_EVENT）
 *
 * 为什么不能只清 user：这些 store 的数据都来自「按角色收窄」的接口，
 * 上一个人的项目、任务、提交、评审还留在内存里，
 * 换账号后会先渲染出别人的数据，直到自己触发一次刷新。
 * 其中 submissions / reviews 最敏感——那里面就是别人的作业与评分。
 *
 * 参数 pinia 可省：在组件 setup 里调用时 Pinia 已激活，
 * 在 main.ts 的事件回调里必须显式传入（那时不在「当前实例」上下文里）。
 */
export function clearBusinessCaches(pinia?: Pinia): void {
  useProjectStore(pinia).reset()
  useTaskStore(pinia).reset()
  useSubmissionStore(pinia).reset()
  useReviewStore(pinia).reset()
  // 成员与统计比其他四个更敏感：换账号后残留的成员表会直接给出「谁是项目的人」，
  // 而统计页会把上一任角色的全校数据原样留在屏幕上
  useMemberStore(pinia).reset()
  useStatsStore(pinia).reset()
}
