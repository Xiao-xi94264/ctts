<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink, useRoute } from 'vue-router'
import { VueDraggable } from 'vue-draggable-plus'
import { ArrowLeft, GripVertical, Search, UserMinus, UserPlus } from 'lucide-vue-next'
import type { User } from '@/api/types'
import { useMemberStore } from '@/stores/member'
import { useProjectStore } from '@/stores/project'
import { useUserStore } from '@/stores/user'
import { toastError, toastSuccess } from '@/utils/toast'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Input from '@/components/ui/Input.vue'
import Skeleton from '@/components/ui/Skeleton.vue'

/**
 * 拖拽用的视图模型。
 *
 * 两栏必须是**同一种类型**才能互相拖：左栏数据来自 `User`，右栏来自 `ProjectMember`，
 * 如果直接拿这两个类型绑 v-model，从左边拖到右边时目标数组里会混进一个 User 对象，
 * 渲染时 `joinTime` 就没有了。统一成 MemberRow 后，两栏渲染逻辑也只有一份。
 */
interface MemberRow {
  userId: number
  realName: string
  username: string
  /** 0 禁用 / 1 启用。禁用学生也能加进项目，但他交不了作业 */
  status: 0 | 1
  /** 加入时间；左栏（候选池）为空串 */
  joinTime: string
}

const route = useRoute()
const memberStore = useMemberStore()
const projectStore = useProjectStore()
const userStore = useUserStore()

const { students, studentsLoading, studentsError } = storeToRefs(memberStore)

/** 路由参数永远是字符串，转不成数字时给个 NaN，下面的四态会兜住 */
const projectId = computed(() => Number(route.params.projectId))

const project = computed(() => projectStore.byId.get(projectId.value) ?? null)

/**
 * 只有「本项目负责人教师」能改成员。
 *
 * 后端是三层限制叠起来的：`@RequireRole({2})` 拦角色，Service 再判归属（403 只能管理自己项目下的成员），
 * 前端这一层只是提前把不能拖的界面收起来，不是安全边界。
 * 管理员也改不了——写成员接口明确只给 role=2，这是刻意的：成员数是提交率的分母，
 * 谁能改分母就必须是谁负责的项目。
 */
const canEdit = computed(() => {
  const current = project.value
  if (!current) return false
  return userStore.isTeacher && current.teacherId === userStore.userInfo?.id
})

/* ---------------------------- 两栏的本地状态 ---------------------------- */

const poolRows = ref<MemberRow[]>([])
const joinedRows = ref<MemberRow[]>([])
const keyword = ref('')
/** 正在等接口返回的 userId，用于禁用该行的按钮，避免连点发出两个相同请求 */
const busyUserId = ref<number | null>(null)

function toRow(user: User | undefined, userId: number, joinTime: string): MemberRow {
  return {
    userId,
    // realName 允许为空（注册时不是必填），空就退回用户名，再空就退回 id
      realName: user?.realName?.trim() || user?.username || `学生 #${userId}`,
    username: user?.username ?? `#${userId}`,
    status: user?.status ?? 1,
    joinTime,
  }
}

/**
 * 从 store 重算两栏。
 *
 * 这是**唯一**的真相源重放入口：拖拽成功要重建（拿服务端返回的真实 joinTime），
 * 拖拽失败也要重建（store 没变，重建就等于回滚）。不要在这里之外手工增删数组，
 * 否则「界面已加、库里没加」这种状态会一直留着。
 */
function rebuild(): void {
  const studentMap = new Map(students.value.map((student) => [student.id, student]))
  const joinedIds = new Set<number>()

  joinedRows.value = memberStore.membersOf(projectId.value).map((member) => {
    joinedIds.add(member.userId)
    return toRow(studentMap.get(member.userId), member.userId, member.joinTime)
  })

  poolRows.value = students.value
    .filter((student) => !joinedIds.has(student.id))
    .map((student) => toRow(student, student.id, ''))
}

const loading = computed(() => studentsLoading.value || memberStore.loadingProjectId === projectId.value)
const loadError = computed(() => studentsError.value || memberStore.membersError)

const filteredPool = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  if (!q) return poolRows.value
  return poolRows.value.filter(
    (row) => row.realName.toLowerCase().includes(q) || row.username.toLowerCase().includes(q),
  )
})

/**
 * 搜索时禁拖。
 *
 * 原因很实在：v-model 绑的是完整数组，而 v-for 渲染的是过滤后的子集，
 * SortableJS 算出来的索引是「子集里的第几个」，拿它去改完整数组必然错位。
 * 按钮那条路径不受影响，所以搜索时仍然能用按钮加人。
 */
const dragDisabled = computed(() => !canEdit.value || keyword.value.trim().length > 0)

onMounted(async () => {
  void projectStore.fetchList()

  // 两个请求互不依赖，并行发。任一失败由各自的 error 承接，页面统一渲染错误态
  await Promise.all([
    memberStore.fetchStudents(),
    memberStore.fetchMembers(projectId.value).catch(() => undefined),
  ])
  rebuild()
})

/* ------------------------------ 加入 / 移出 ------------------------------ */

async function addMember(row: MemberRow): Promise<void> {
  if (busyUserId.value !== null) return
  busyUserId.value = row.userId
  try {
    await memberStore.add(projectId.value, row.userId)
    rebuild()
    toastSuccess(`已把 ${row.realName} 加入本项目`)
  } catch (e) {
    // 后端会给出的原文：重复加入 / 只能加学生 / 用户不存在 / 不是自己的项目
    rebuild()
    toastError(e instanceof Error ? e.message : '加入失败')
  } finally {
    busyUserId.value = null
  }
}

async function removeMember(row: MemberRow): Promise<void> {
  if (busyUserId.value !== null) return
  busyUserId.value = row.userId
  try {
    await memberStore.remove(projectId.value, row.userId)
    rebuild()
    toastSuccess(`已把 ${row.realName} 移出本项目`)
  } catch (e) {
    rebuild()
    toastError(e instanceof Error ? e.message : '移出失败')
  } finally {
    busyUserId.value = null
  }
}

/**
 * SortableJS 的 onAdd 事件。这个对象由 Sortable 直接抛出，没有随库提供的完整 TS 声明，
 * 这里只声明实际用到的三个字段。
 */
interface SortableAddEvent {
  /** 被拖动的那个 DOM 元素——行上带了 data-user-id，是最可靠的定位依据 */
  item?: HTMLElement
  newIndex?: number
  oldIndex?: number
}

/**
 * 从事发元素反查行对象。
 *
 * 为什么不直接用 `newIndex` 当数组下标：那是「拖放完成后 DOM 里的位置」。
 * v-model 的同步时机由库内部控制，若在 onAdd 里读数组，可能拿到插入前的旧快照，
 * 于是把**别的学生**当成被拖的人加进项目（实测过：右栏里出现了一个本来在左栏的人，
 * 而接口里没有新成员）。
 * 行上有 data-user-id，直接按 id 查，与索引无关。
 */
function rowOfEvent(evt: SortableAddEvent): MemberRow | undefined {
  const raw = evt.item?.dataset?.userId
  if (raw !== undefined) {
    const id = Number(raw)
    if (!Number.isNaN(id)) {
      return (
        joinedRows.value.find((row) => row.userId === id) ??
        poolRows.value.find((row) => row.userId === id)
      )
    }
  }
  // 兜底：拿不到 data 属性时才退回索引（正常渲染下不会走到）
  const index = evt.newIndex
  if (index === undefined) return undefined
  return joinedRows.value[index] ?? poolRows.value[index]
}

/** 左侧 → 右侧：加入 */
function onDropToJoined(evt: SortableAddEvent): void {
  const row = rowOfEvent(evt)
  if (!row) return rebuild()
  void addMember(row)
}

/** 右侧 → 左侧：移出 */
function onDropToPool(evt: SortableAddEvent): void {
  const row = rowOfEvent(evt)
  if (!row) return rebuild()
  void removeMember(row)
}

function reload(): void {
  void memberStore.fetchStudents(true)
  void memberStore.fetchMembers(projectId.value, true).then(rebuild).catch(() => undefined)
}
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-5">
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <RouterLink
          to="/projects"
          class="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft class="size-3.5" />
          返回项目列表
        </RouterLink>
        <h1 class="mt-2 truncate text-xl font-semibold tracking-tight">
          成员管理
          <span v-if="project" class="text-muted-foreground">· {{ project.title }}</span>
        </h1>
        <p class="mt-1 text-xs text-muted-foreground">
          已加入 <span class="font-medium text-foreground">{{ joinedRows.length }}</span> 人 ·
          候选 <span class="font-medium text-foreground">{{ poolRows.length }}</span> 人 ·
          成员数是提交率的分母
        </p>
      </div>
    </header>

    <!-- 权限提示：不是负责人就没有拖拽，也不该让他猜为什么拖不动 -->
    <p
      v-if="project && !canEdit"
      class="rounded-md border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300"
    >
      只有本项目的负责人教师可以调整成员。当前为只读视图。
    </p>

    <div v-else-if="canEdit" class="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
      把学生从左侧拖到右侧即可加入，反向拖出即移出；也可以直接点行尾的按钮。
    </div>

    <!-- 四态：加载 -->
    <div v-if="loading" class="grid gap-3 md:grid-cols-2">
      <Skeleton class="h-72" />
      <Skeleton class="h-72" />
    </div>

    <!-- 四态：出错 -->
    <div v-else-if="loadError" class="rounded-lg border border-destructive/30 bg-destructive/5 p-5">
      <p class="text-sm font-medium text-destructive">成员数据加载失败</p>
      <p class="mt-1 text-xs text-muted-foreground">{{ loadError }}</p>
      <Button variant="outline" size="sm" class="mt-3" @click="reload">重试</Button>
    </div>

    <!-- 四态：数据（两栏本身各自还有空态） -->
    <div v-else class="grid gap-4 md:grid-cols-2">
      <!-- 左：候选学生 -->
      <section class="flex flex-col rounded-lg border bg-card">
        <header class="flex items-center justify-between gap-2 border-b px-3 py-2.5">
          <h2 class="text-sm font-medium">全部学生</h2>
          <span class="text-xs text-muted-foreground">{{ filteredPool.length }} / {{ poolRows.length }}</span>
        </header>

        <div class="relative px-3 py-2">
          <Search class="pointer-events-none absolute left-5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input v-model="keyword" class="h-8 pl-7 text-xs" placeholder="搜索姓名或用户名（搜索时禁用拖拽）" />
        </div>

        <VueDraggable
          v-model="poolRows"
          :group="{ name: 'ctts-members', pull: true, put: true }"
          :sort="false"
          :animation="150"
          ghost-class="opacity-40"
          :disabled="dragDisabled"
          :filter="'.no-drag'"
          :prevent-on-filter="false"
          data-testid="pool"
          class="min-h-[8rem] flex-1 space-y-1.5 px-3 pb-3"
          @add="onDropToPool"
        >
          <div
            v-for="row in filteredPool"
            :key="row.userId"
            :data-user-id="row.userId"
            class="group flex items-center gap-2 rounded-md border bg-background px-2.5 py-2"
            :class="canEdit ? 'cursor-grab active:cursor-grabbing' : ''"
          >
            <GripVertical v-if="canEdit" class="size-3.5 shrink-0 text-muted-foreground/40 group-hover:text-muted-foreground" />
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm">{{ row.realName }}</p>
              <p class="truncate text-xs text-muted-foreground">@{{ row.username }}</p>
            </div>
            <Badge v-if="row.status === 0" variant="muted" class="shrink-0">已禁用</Badge>
            <Button
              v-if="canEdit"
              class="no-drag"
              variant="ghost"
              size="icon"
              :disabled="busyUserId === row.userId"
              :title="`把 ${row.realName} 加入本项目`"
              @click="addMember(row)"
            >
              <UserPlus class="size-3.5" />
            </Button>
          </div>
        </VueDraggable>

        <div v-if="filteredPool.length === 0" class="px-3 pb-3">
          <EmptyState
            :title="keyword.trim() ? '没有匹配的学生' : '候选池已空'"
            :description="
              keyword.trim()
                ? `没有姓名或用户名包含「${keyword.trim()}」的学生`
                : '所有学生都已经在这个项目里了'
            "
          >
            <Button v-if="keyword.trim()" variant="outline" size="sm" @click="keyword = ''">清除搜索</Button>
          </EmptyState>
        </div>
      </section>

      <!-- 右：已加入 -->
      <section class="flex flex-col rounded-lg border bg-card">
        <header class="flex items-center justify-between gap-2 border-b px-3 py-2.5">
          <h2 class="text-sm font-medium">已加入本项目</h2>
          <span class="text-xs text-muted-foreground">{{ joinedRows.length }} 人</span>
        </header>

        <!-- 占位高度与左栏搜索框对齐，两栏的行才能横着对起来 -->
        <div class="px-3 py-2 text-xs text-muted-foreground">
          拖回左侧即移出；移出后可以重新加入
        </div>

        <VueDraggable
          v-model="joinedRows"
          :group="{ name: 'ctts-members', pull: true, put: true }"
          :sort="false"
          :animation="150"
          ghost-class="opacity-40"
          :disabled="dragDisabled"
          :filter="'.no-drag'"
          :prevent-on-filter="false"
          data-testid="joined"
          class="min-h-[8rem] flex-1 space-y-1.5 px-3 pb-3"
          @add="onDropToJoined"
        >
          <div
            v-for="row in joinedRows"
            :key="row.userId"
            :data-user-id="row.userId"
            class="group flex items-center gap-2 rounded-md border bg-background px-2.5 py-2"
            :class="canEdit ? 'cursor-grab active:cursor-grabbing' : ''"
          >
            <GripVertical v-if="canEdit" class="size-3.5 shrink-0 text-muted-foreground/40 group-hover:text-muted-foreground" />
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm">{{ row.realName }}</p>
              <p class="truncate text-xs text-muted-foreground">
                @{{ row.username }}
                <span v-if="row.joinTime">· 加入于 {{ row.joinTime }}</span>
              </p>
            </div>
            <Badge v-if="row.status === 0" variant="muted" class="shrink-0">已禁用</Badge>
            <Button
              v-if="canEdit"
              class="no-drag text-destructive hover:text-destructive"
              variant="ghost"
              size="icon"
              :disabled="busyUserId === row.userId"
              :title="`把 ${row.realName} 移出本项目`"
              @click="removeMember(row)"
            >
              <UserMinus class="size-3.5" />
            </Button>
          </div>
        </VueDraggable>

        <div v-if="joinedRows.length === 0" class="px-3 pb-3">
          <EmptyState title="还没有成员" description="从左侧把学生拖进来，该项目的提交率才有分母" />
        </div>
      </section>
    </div>
  </div>
</template>
