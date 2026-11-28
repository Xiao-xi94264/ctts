import { http } from '@/utils/request'
import type { Review, ReviewCreatePayload, ReviewFilter, ReviewUpdatePayload } from './types'

/**
 * 评审列表，按角色收窄：
 * 学生→自己提交收到的；教师→自己写的；管理员→全部。
 *
 * `submissionId` / `reviewerId` 只能在角色允许的范围内**继续收窄**，不能越界：
 * 教师传别人的 reviewerId 拿到的是空数组，不是别人的评分。
 *
 * 两个筛选参数必须传数字。传 `abc` 后端给 400「参数 submissionId 类型不正确」，
 * 而不是静默忽略——这正是 v1.1 补这两个参数的原因（曾经静默返回全表，
 * 调用方取 data[0] 删错了记录）。
 */
export function fetchReviews(filter: ReviewFilter = {}): Promise<Review[]> {
  return http.get<Review[]>('/reviews', { params: filter })
}

export function fetchReviewById(id: number): Promise<Review> {
  return http.get<Review>(`/reviews/${id}`)
}

/**
 * 新建评审。**同事务把提交状态改为 2**，前端要跟着把那条提交标成「已评审」。
 * 一个提交只评一次：重复时 400，提示里带已有评审 id 与正确的改分方式。
 * 只能评自己项目下的提交，否则 403。
 */
export function createReview(payload: ReviewCreatePayload): Promise<Review> {
  return http.post<Review>('/reviews', payload)
}

export function updateReview(id: number, payload: ReviewUpdatePayload): Promise<Review> {
  return http.put<Review>(`/reviews/${id}`, payload)
}

/** 删除评议会把提交状态回退为 1（待评审），同一事务 */
export function deleteReview(id: number): Promise<null> {
  return http.delete<null>(`/reviews/${id}`)
}
