import { http } from '@/utils/request'
import type { Submission, SubmissionCreatePayload, SubmissionUpdatePayload } from './types'

/**
 * 提交列表，**裸数组不带分页**。
 * 后端已按角色收窄：学生→自己的；教师→自己项目下的；管理员→全部。
 * 同一个接口在三个角色下是三种数据集，前端不做二次过滤（会漏掉教师视角）。
 */
export function fetchSubmissions(): Promise<Submission[]> {
  return http.get<Submission[]>('/submissions')
}

/** 别人的提交返回 403，不存在 404 */
export function fetchSubmissionById(id: number): Promise<Submission> {
  return http.get<Submission>(`/submissions/${id}`)
}

/**
 * 提交任务。
 * 同一任务只能交一份：重复时 400「该任务已提交（id=58），修改内容请调用 PUT /submissions/58」。
 * 那句提示里带出了已有记录的 id，调用方可以据此直接转成改交。
 */
export function createSubmission(payload: SubmissionCreatePayload): Promise<Submission> {
  return http.post<Submission>('/submissions', payload)
}

export function updateSubmission(
  id: number,
  payload: SubmissionUpdatePayload,
): Promise<Submission> {
  return http.put<Submission>(`/submissions/${id}`, payload)
}

/**
 * 删自己的提交。后端在同一事务里级联逻辑删除它的评审，
 * 所以不会收到「仍被引用」的 400；删掉后同一任务可以重新提交。
 */
export function deleteSubmission(id: number): Promise<null> {
  return http.delete<null>(`/submissions/${id}`)
}
