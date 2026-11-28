import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { fetchUserById, login as loginApi } from '@/api/auth'
import type { LoginPayload, User } from '@/api/types'
import { roleName } from '@/utils/format'
import { TOKEN_KEY, USER_KEY } from '@/utils/request'

/** 手改 localStorage 会把 JSON 改坏，读的时候必须兜住 */
function readCachedUser(): User | null {
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as User
  } catch {
    localStorage.removeItem(USER_KEY)
    return null
  }
}

/** 登录响应里 password 恒为 null，但字段还在，存之前剔掉更干净 */
function withoutPassword(user: User): User {
  const copy: Record<string, unknown> = { ...user }
  delete copy.password
  return copy as unknown as User
}

export const useUserStore = defineStore('user', () => {
  // 初始值直接取自 localStorage：刷新页面不掉登录态
  const token = ref<string>(localStorage.getItem(TOKEN_KEY) ?? '')
  const userInfo = ref<User | null>(readCachedUser())

  /**
   * 登录态 = token 与用户信息同时存在。
   * 只判 token 是不够的：localStorage 被手工改过（只剩 token）时，
   * role 会是 0、菜单全空，但路由守卫却认为"已登录"，页面就废在中间态。
   */
  const isLogin = computed(() => token.value.length > 0 && userInfo.value !== null)
  /** 用 number 而不是 Role：守卫里要做 includes 比较，也方便 ?? 0 表示未登录 */
  const role = computed<number>(() => userInfo.value?.role ?? 0)
  const roleLabel = computed(() => (userInfo.value ? roleName(userInfo.value.role) : ''))
  const username = computed(() => userInfo.value?.username ?? '')
  const realName = computed(() => userInfo.value?.realName ?? '')
  const isStudent = computed(() => role.value === 1)
  const isTeacher = computed(() => role.value === 2)
  const isAdmin = computed(() => role.value === 3)

  function persist(nextToken: string, user: User): void {
    token.value = nextToken
    userInfo.value = user
    localStorage.setItem(TOKEN_KEY, nextToken)
    localStorage.setItem(USER_KEY, JSON.stringify(user))
  }

  /** 注意取的是 data.user，不是 data.userInfo */
  async function login(payload: LoginPayload): Promise<User> {
    const data = await loginApi(payload)
    const user = withoutPassword(data.user)
    persist(data.token, user)
    return user
  }

  function logout(): void {
    token.value = ''
    userInfo.value = null
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  }

  /**
   * 用 token 换一次最新用户信息。
   * 用途：角色被管理员改过之后，本地缓存是旧的，刷新一次就同步了。
   */
  async function fetchMe(): Promise<User | null> {
    if (!userInfo.value) return null
    const fresh = await fetchUserById(userInfo.value.id)
    const user = withoutPassword(fresh)
    userInfo.value = user
    localStorage.setItem(USER_KEY, JSON.stringify(user))
    return user
  }

  return {
    token,
    userInfo,
    isLogin,
    role,
    roleLabel,
    username,
    realName,
    isStudent,
    isTeacher,
    isAdmin,
    login,
    logout,
    fetchMe,
  }
})
