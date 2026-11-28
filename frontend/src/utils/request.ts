import axios, {
  type AxiosError,
  type AxiosRequestConfig,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'
import type { Result } from '@/api/types'

export const TOKEN_KEY = 'ctts-token'
export const USER_KEY = 'ctts-user'
/** 被踢下线的具体原因，登录页读一次就清掉 */
export const FLASH_KEY = 'ctts-flash'

/**
 * 身份失效事件。
 * request.ts 刻意 **不** import pinia store 和 router：
 * store → api → request 已经是一条链，再让 request 反向引 store 就成环，
 * 打包时会拿到 undefined。用事件解耦，监听方在 main.ts 里注册。
 */
export const UNAUTHORIZED_EVENT = 'ctts:unauthorized'

/** 带状态码的错误，业务层可以按 status 分支，也能直接读 message 展示 */
export class HttpError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}

const instance = axios.create({
  // 相对路径：开发期由 Vite proxy 转发，生产由 Nginx 同源代理
  baseURL: '/api',
  timeout: 10000,
})

instance.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

instance.interceptors.response.use(
  (response: AxiosResponse) => {
    // 能走到这里说明 HTTP 是 2xx。后端的 code 与 HTTP 同值，所以直接剥壳。
    // 类型上这里本该返回 AxiosResponse，但运行时我们只要 data，
    // 用 as unknown as 收口；对外的真实类型由下面的 http.get<T>() 泛型声明。
    return response.data.data as unknown as AxiosResponse
  },
  (error: AxiosError<Result<unknown>>) => {
    const status = error.response?.status
    const message = error.response?.data?.message ?? error.message ?? '网络异常，请稍后重试'

    // 登录接口的 401 是「用户名或密码错误」，属于表单校验失败，
    // 不是身份失效，绝不能触发全局踢人逻辑。
    const isLoginRequest = error.config?.url?.includes('/users/login') ?? false

    if (status === 401 && !isLoginRequest) {
      sessionStorage.setItem(FLASH_KEY, message)
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(USER_KEY)
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail: message }))
    }

    // 403 只提示不跳转：它表示「角色或归属不对」，身份本身是有效的。
    // 400/404/409 的 message 后端写得很具体，交给调用方直接展示。
    return Promise.reject(new HttpError(message, status))
  },
)

/**
 * 解包后的 http。调用处直接拿到 data，不用每次写 res.data.data。
 */
type Http = {
  get<T>(url: string, config?: AxiosRequestConfig): Promise<T>
  post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T>
  put<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T>
  delete<T>(url: string, config?: AxiosRequestConfig): Promise<T>
}

export const http = instance as unknown as Http
