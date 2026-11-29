/**
 * 后端契约类型（单一来源）。
 * 这里的每个字段都对着 `docs/03-接口文档.md` 的真实响应，不是照着课件猜的。
 */

/** 统一响应壳：code 与 HTTP 状态码取同一个值 */
export interface Result<T> {
  code: number
  message: string
  data: T
}

/**
 * 分页壳。
 * 注意字段是 list / total / page / pageSize，
 * 不是很多脚手架默认的 records / total。
 */
export interface PageVO<T> {
  list: T[]
  total: number
  page: number
  pageSize: number
}

/** 角色：1 学生 / 2 教师 / 3 管理员（数字，不是 'student' 这种字符串） */
export type Role = 1 | 2 | 3

export interface User {
  id: number
  username: string
  realName: string
  role: Role
  phone: string | null
  email: string | null
  /** 1 启用 / 0 禁用 */
  status: 0 | 1
  /** 后端已格式化成 'yyyy-MM-dd HH:mm:ss'，前端直接显示，不用解析 */
  createTime: string
  updateTime: string
}

export interface LoginPayload {
  username: string
  password: string
}

/**
 * 登录返回：data.user + data.token。
 * 课件示例是 data.userInfo，这里是 user —— 照抄课件会取到 undefined。
 */
export interface LoginResult {
  user: User
  token: string
}

/* ------------------------------ 项目 ------------------------------ */

export interface Project {
  id: number
  title: string
  description: string | null
  /** 建项目时由 token 覆盖，不可改 */
  teacherId: number
  /** yyyy-MM-dd */
  startDate: string
  /** yyyy-MM-dd */
  endDate: string
  /** 1 进行中 / 0 已归档（后端 `status` 是业务状态，与逻辑删除的 `deleted` 是两件事） */
  status: 0 | 1
  createTime: string
  updateTime: string
}

/** 建项目：三个必填，其余可选 */
export interface ProjectCreatePayload {
  title: string
  description?: string | null
  startDate: string
  endDate: string
}

/** 改项目是**部分更新**：只传要改的字段，一个都不传会 400 */
export type ProjectUpdatePayload = Partial<ProjectCreatePayload>

/* ------------------------------ 任务 ------------------------------ */

export interface Task {
  id: number
  projectId: number
  title: string
  description: string | null
  /** yyyy-MM-dd HH:mm:ss（空格分隔，不是 ISO 的 T） */
  deadline: string
  totalScore: number
  createTime: string
  updateTime: string
}

export interface TaskCreatePayload {
  projectId: number
  title: string
  description?: string | null
  /** 必须是 'yyyy-MM-dd HH:mm:ss' 空格格式，传 T 会 400 */
  deadline: string
  /** 不传时后端补 100 */
  totalScore?: number
}

/** projectId 不可改：任务归属在创建时定死 */
export type TaskUpdatePayload = Partial<Omit<TaskCreatePayload, 'projectId'>>

/* ------------------------------ 成员 ------------------------------ */

export interface ProjectMember {
  id: number
  projectId: number
  userId: number
  joinTime: string
}

/** 加入成员：projectId 只认路径，body 里传了也被忽略 */
export interface MemberAddPayload {
  userId: number
}

/* ------------------------------ 用户管理 ------------------------------ */

/**
 * 新建用户：username / password / role 是后端的 Create 组必填。
 * 缺哪个后端会 400 并指名哪个字段（D15），前端仍先在本地拦一遍，省一次往返。
 */
export interface UserCreatePayload {
  username: string
  password: string
  role: Role
  realName?: string | null
  phone?: string | null
  email?: string | null
}

/**
 * 改用户是**部分更新**：只传要改的字段。
 * password 不在可改范围——改密是另一件事，PUT 传了也不会生效。
 */
export type UserUpdatePayload = Partial<
  Pick<User, 'username' | 'realName' | 'role' | 'phone' | 'email'>
>

/* ------------------------------ 统计 ------------------------------ */

/**
 * 按项目统计。
 *
 * 注意两个可能为 **null** 的字段——它们不是 0：
 * - `submitRate`：分母（成员数 × 任务数）为 0 时，这个项目没有"提交率"这个属性
 * - `avgScore`：还没有任何评审
 * 按 number 处理会算出 `NaN%` 并渲染进进度条宽度，所以类型这里如实标 `| null`。
 */
export interface ProjectStats {
  projectId: number
  projectTitle: string
  /** 任务数 */
  taskCount: number
  /** 项目成员数（只含学生） */
  memberCount: number
  /** 提交条数（含重复提交） */
  submissionCount: number
  /** 提交份数（同一学生对同一任务去重）—— 提交率的分子 */
  submittedPairCount: number
  /** 已评审条数 */
  reviewedCount: number
  /** 应交份数 = 成员数 × 任务数 */
  expectedCount: number
  /** 提交率 0～1；分母为 0 时为 null */
  submitRate: number | null
  /** 平均分；无评审时为 null */
  avgScore: number | null
}

/* ------------------------------ 提交 ------------------------------ */

/**
 * 提交状态：1 待评审 / 2 已评审。
 * 这两个值不是客户端能写的——POST 落库时固定 1，评审接口在同一个事务里改成 2。
 */
export type SubmissionStatus = 1 | 2

export interface Submission {
  id: number
  taskId: number
  /** token 的 sub，请求体里传什么都不作数 */
  userId: number
  content: string | null
  fileUrl: string | null
  submitTime: string
  status: SubmissionStatus
}

/**
 * 提交成果：只有 taskId 必填。
 * `userId` / `submitTime` / `status` 都不可写——传了会被静默忽略或覆盖。
 */
export interface SubmissionCreatePayload {
  taskId: number
  content?: string | null
  fileUrl?: string | null
}

/** 改交是部分更新：只能改 content / fileUrl，改不了交的是哪个任务 */
export type SubmissionUpdatePayload = Partial<Omit<SubmissionCreatePayload, 'taskId'>>

/* ------------------------------ 评审 ------------------------------ */

export interface Review {
  id: number
  submissionId: number
  /** 写这条评审的教师，token 的 sub */
  reviewerId: number
  score: number
  comment: string | null
  reviewTime: string
}

export interface ReviewCreatePayload {
  submissionId: number
  /** 后端没有范围校验，前端按任务的 totalScore 限幅 */
  score: number
  comment?: string | null
}

/** 改分：评的是哪份提交、谁评的，都不可变 */
export type ReviewUpdatePayload = Partial<Pick<Review, 'score' | 'comment'>>

export interface ReviewFilter {
  submissionId?: number
  reviewerId?: number
}
