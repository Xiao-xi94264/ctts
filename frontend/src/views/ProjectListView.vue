<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'
import { ArrowRight, LayoutGrid, List, Pencil, Plus, Search, Trash2, Users } from 'lucide-vue-next'
import type { Project } from '@/api/types'
import { useProjectStore } from '@/stores/project'
import { useUserStore } from '@/stores/user'
import { projectStatusText } from '@/utils/format'
import { toastSuccess } from '@/utils/toast'
import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Dialog from '@/components/ui/Dialog.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Input from '@/components/ui/Input.vue'
import Skeleton from '@/components/ui/Skeleton.vue'
import ProjectFormDialog from '@/components/business/ProjectFormDialog.vue'

const projectStore = useProjectStore()
const userStore = useUserStore()

/**
 * storeToRefs 的规矩：要「值」必须经过它，要「方法」直接解构。
 * 直接 `const { list } = useProjectStore()` 拿到的是一个普通数组快照，
 * 之后 store 里换了引用，页面也不会重新渲染——第 16 课专门警告过这个坑。
 */
const { list, loading, error } = storeToRefs(projectStore)
const { fetchList } = projectStore

const keyword = ref('')
const viewMode = ref<'card' | 'table'>('card')

/**
 * 后端 GET /projects 没有筛选参数（见 docs/03 第 4 节），
 * 所以搜索只能在前端过滤。数据量是「一个学校的项目数」，几 KB，完全够用。
 */
const filtered = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  if (!q) return list.value
  return list.value.filter(
    (project) =>
      project.title.toLowerCase().includes(q) ||
      (project.description ?? '').toLowerCase().includes(q),
  )
})

/** 只有教师能建项目；管理员也调不了（后端 @RequireRole({2}) 是「角色」级限制） */
const canManage = computed(() => userStore.isTeacher)

/**
 * 成员管理入口：教师与管理员可见。
 * 页面本身对 [2,3] 开放（读接口任意登录可读），但真正能改成员的只有项目负责人教师，
 * 页面里会按 project.teacherId 判一次。
 */
const canSeeMembers = computed(() => userStore.isTeacher || userStore.isAdmin)

/** 教师能看到全部项目，但只能改/删自己名下的 */
function isMine(project: Project): boolean {
  return project.teacherId === userStore.userInfo?.id
}

onMounted(() => {
  void fetchList()
})

function reload(): void {
  void fetchList(true)
}

/* ---------------------------- 新建 / 编辑 ---------------------------- */

const formOpen = ref(false)
const editing = ref<Project | null>(null)

function openCreate(): void {
  editing.value = null
  formOpen.value = true
}

function openEdit(project: Project): void {
  editing.value = project
  formOpen.value = true
}

/* ------------------------------ 删除 ------------------------------ */

const deleteTarget = ref<Project | null>(null)
const deleting = ref(false)
const deleteError = ref('')

function askDelete(project: Project): void {
  deleteTarget.value = project
  deleteError.value = ''
}

function closeDelete(): void {
  if (deleting.value) return
  deleteTarget.value = null
  deleteError.value = ''
}

async function confirmDelete(): Promise<void> {
  if (!deleteTarget.value) return

  deleting.value = true
  deleteError.value = ''
  try {
    await projectStore.remove(deleteTarget.value.id)
    toastSuccess('项目已删除')
    deleteTarget.value = null
  } catch (e) {
    // 项目下还有任务时后端返回 400「项目下还有 N 个任务，不能删除；请先删除任务」
    deleteError.value = e instanceof Error ? e.message : '删除失败'
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-5">
    <!-- 标题与操作 -->
    <header class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold tracking-tight">项目管理</h1>
        <p class="mt-1 text-xs text-muted-foreground">
          共 {{ list.length }} 个项目
          <span v-if="keyword.trim()">· 匹配 {{ filtered.length }} 个</span>
          <span v-if="!canManage" class="ml-1">· 只有教师可以创建项目</span>
        </p>
      </div>

      <div class="flex items-center gap-2">
        <div class="flex rounded-md border p-0.5">
          <button
            type="button"
            class="flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors"
            :class="viewMode === 'card' ? 'bg-accent font-medium' : 'text-muted-foreground'"
            @click="viewMode = 'card'"
          >
            <LayoutGrid class="size-3.5" />
            卡片
          </button>
          <button
            type="button"
            class="flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors"
            :class="viewMode === 'table' ? 'bg-accent font-medium' : 'text-muted-foreground'"
            @click="viewMode = 'table'"
          >
            <List class="size-3.5" />
            表格
          </button>
        </div>

        <Button v-if="canManage" size="sm" @click="openCreate">
          <Plus class="size-4" />
          新建项目
        </Button>
      </div>
    </header>

    <!-- 搜索 -->
    <div class="relative max-w-sm">
      <Search class="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input v-model="keyword" class="pl-8" placeholder="按名称或描述搜索…" />
    </div>

    <!-- 四态之一：加载中 -->
    <div v-if="loading" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <Skeleton v-for="i in 3" :key="i" class="h-40" />
    </div>

    <!-- 四态之二：出错 -->
    <div v-else-if="error" class="rounded-lg border border-destructive/30 bg-destructive/5 p-5">
      <p class="text-sm font-medium text-destructive">项目列表加载失败</p>
      <p class="mt-1 text-xs text-muted-foreground">{{ error }}</p>
      <Button variant="outline" size="sm" class="mt-3" @click="reload">重试</Button>
    </div>

    <!-- 四态之三：空。要区分「一个都没有」和「搜不到」 -->
    <EmptyState
      v-else-if="filtered.length === 0"
      :title="keyword.trim() ? '没有匹配的项目' : '还没有项目'"
      :description="
        keyword.trim()
          ? `没有名称或描述包含「${keyword.trim()}」的项目`
          : canManage
            ? '创建第一个项目，然后在里面下发任务'
            : '教师还没有创建项目，稍后再来看看'
      "
    >
      <Button v-if="keyword.trim()" variant="outline" @click="keyword = ''">清除搜索</Button>
      <Button v-else-if="canManage" @click="openCreate">
        <Plus class="size-4" />
        新建项目
      </Button>
    </EmptyState>

    <!-- 四态之四：有数据 -->
    <template v-else>
      <!-- 卡片视图。TransitionGroup：删掉一个项目时那张卡片缩小淡出，
           其余卡片平滑补位（网格场景 move 动画比列表更明显） -->
      <TransitionGroup
        v-if="viewMode === 'card'"
        name="card"
        tag="div"
        class="relative grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        <article
          v-for="project in filtered"
          :key="project.id"
          class="flex flex-col rounded-lg border bg-card p-4 text-card-foreground transition-colors hover:border-ring/40"
        >
          <div class="flex items-start justify-between gap-2">
            <RouterLink
              :to="`/projects/${project.id}/tasks`"
              class="min-w-0 text-sm font-medium hover:underline"
            >
              {{ project.title }}
            </RouterLink>
            <Badge :variant="project.status === 1 ? 'success' : 'muted'" class="shrink-0">
              {{ projectStatusText(project.status) }}
            </Badge>
          </div>

          <p class="mt-1.5 line-clamp-2 min-h-[2.5rem] text-xs text-muted-foreground">
            {{ project.description || '暂无描述' }}
          </p>

          <p class="mt-2 text-xs text-muted-foreground">
            {{ project.startDate }} 至 {{ project.endDate }}
          </p>

          <div class="mt-3 flex items-center justify-between border-t pt-3">
            <div class="flex items-center gap-3">
              <RouterLink
                :to="`/projects/${project.id}/tasks`"
                class="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                查看任务
                <ArrowRight class="size-3.5" />
              </RouterLink>
              <RouterLink
                v-if="canSeeMembers"
                :to="`/projects/${project.id}/members`"
                class="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <Users class="size-3.5" />
                成员
              </RouterLink>
            </div>

            <div v-if="canManage" class="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                class="size-7"
                :disabled="!isMine(project)"
                :title="isMine(project) ? '编辑' : '只能编辑自己创建的项目'"
                @click="openEdit(project)"
              >
                <Pencil class="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                class="size-7 text-destructive hover:text-destructive"
                :disabled="!isMine(project)"
                :title="isMine(project) ? '删除' : '只能删除自己创建的项目'"
                @click="askDelete(project)"
              >
                <Trash2 class="size-3.5" />
              </Button>
            </div>
          </div>
        </article>
      </TransitionGroup>

      <!-- 表格视图 -->
      <div v-else class="overflow-x-auto rounded-lg border bg-card">
        <table class="w-full text-sm">
          <thead class="border-b bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th class="px-4 py-2.5 text-left font-medium">项目</th>
              <th class="px-4 py-2.5 text-left font-medium">描述</th>
              <th class="px-4 py-2.5 text-left font-medium">周期</th>
              <th class="px-4 py-2.5 text-left font-medium">状态</th>
              <th class="px-4 py-2.5 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="project in filtered" :key="project.id" class="border-b last:border-0">
              <td class="max-w-[16rem] truncate px-4 py-2.5">
                <RouterLink :to="`/projects/${project.id}/tasks`" class="font-medium hover:underline">
                  {{ project.title }}
                </RouterLink>
              </td>
              <td class="max-w-[20rem] truncate px-4 py-2.5 text-xs text-muted-foreground">
                {{ project.description || '—' }}
              </td>
              <td class="whitespace-nowrap px-4 py-2.5 text-xs text-muted-foreground">
                {{ project.startDate }} ~ {{ project.endDate }}
              </td>
              <td class="px-4 py-2.5">
                <Badge :variant="project.status === 1 ? 'success' : 'muted'">
                  {{ projectStatusText(project.status) }}
                </Badge>
              </td>
              <td class="px-4 py-2.5 text-right">
                <div class="flex items-center justify-end gap-1">
                  <RouterLink
                    :to="`/projects/${project.id}/tasks`"
                    class="rounded px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  >
                    任务
                  </RouterLink>
                  <RouterLink
                    v-if="canSeeMembers"
                    :to="`/projects/${project.id}/members`"
                    class="rounded px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  >
                    成员
                  </RouterLink>
                  <Button
                    v-if="canManage"
                    variant="ghost"
                    size="icon"
                    class="size-7"
                    :disabled="!isMine(project)"
                    :title="isMine(project) ? '编辑' : '只能编辑自己创建的项目'"
                    @click="openEdit(project)"
                  >
                    <Pencil class="size-3.5" />
                  </Button>
                  <Button
                    v-if="canManage"
                    variant="ghost"
                    size="icon"
                    class="size-7 text-destructive hover:text-destructive"
                    :disabled="!isMine(project)"
                    :title="isMine(project) ? '删除' : '只能删除自己创建的项目'"
                    @click="askDelete(project)"
                  >
                    <Trash2 class="size-3.5" />
                  </Button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <ProjectFormDialog v-model:open="formOpen" :project="editing" />

    <!-- 删除确认：400 的原文展示在这里，而不是一闪而过的 toast -->
    <Dialog
      :open="deleteTarget !== null"
      title="删除项目"
      description="逻辑删除，记录仍在库里（deleted = 该行 id），列表不再显示"
      @update:open="(open) => !open && closeDelete()"
    >
      <div class="space-y-4">
        <p class="text-sm">
          确定删除「<span class="font-medium">{{ deleteTarget?.title }}</span>」吗？
        </p>

        <p v-if="deleteError" class="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {{ deleteError }}
        </p>

        <div class="flex justify-end gap-2">
          <Button variant="outline" :disabled="deleting" @click="closeDelete">取消</Button>
          <Button variant="destructive" :disabled="deleting" @click="confirmDelete">
            {{ deleting ? '删除中…' : '确认删除' }}
          </Button>
        </div>
      </div>
    </Dialog>
  </div>
</template>

<style scoped>
/* 卡片网格的增删过渡（P5）：删除项目时卡片缩小淡出，其余补位。
   leave-active 的 absolute 是让退场卡片脱离网格流，补位动画才平滑。 */
.card-enter-active,
.card-leave-active {
  transition: all 0.25s ease;
}

.card-enter-from,
.card-leave-to {
  opacity: 0;
  transform: scale(0.92);
}

.card-leave-active {
  position: absolute;
}

.card-move {
  transition: transform 0.25s ease;
}
</style>
