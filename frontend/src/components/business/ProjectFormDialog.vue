<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Project } from '@/api/types'
import { useProjectStore } from '@/stores/project'
import Button from '@/components/ui/Button.vue'
import Dialog from '@/components/ui/Dialog.vue'
import Input from '@/components/ui/Input.vue'
import Textarea from '@/components/ui/Textarea.vue'
import { toastSuccess } from '@/utils/toast'

const props = defineProps<{
  open: boolean
  /** 传了就是编辑，不传是新建 */
  project?: Project | null
}>()

const emit = defineEmits<{
  'update:open': [boolean]
  saved: [Project]
}>()

const projectStore = useProjectStore()

const form = ref({ title: '', description: '', startDate: '', endDate: '' })
const submitting = ref(false)
const error = ref('')

const isEdit = computed(() => Boolean(props.project))

/**
 * 每次打开都重置表单。
 * 不重置会出现「上次编辑的内容第一次新建时还留在框里」——
 * 因为对话框组件是常驻的，只有 open 在变。
 */
watch(
  () => props.open,
  (open) => {
    if (!open) return
    error.value = ''
    form.value = props.project
      ? {
          title: props.project.title,
          description: props.project.description ?? '',
          startDate: props.project.startDate,
          endDate: props.project.endDate,
        }
      : { title: '', description: '', startDate: '', endDate: '' }
  },
  { immediate: true },
)

async function submit(): Promise<void> {
  error.value = ''

  // 前端只挡「明显不合法」，真正的必填校验在后端 @Validated(Create)
  if (!form.value.title.trim()) {
    error.value = '请填写项目名称'
    return
  }
  if (!form.value.startDate || !form.value.endDate) {
    error.value = '请选择起止日期'
    return
  }
  if (form.value.endDate < form.value.startDate) {
    error.value = '结束日期不能早于开始日期'
    return
  }

  submitting.value = true
  try {
    const payload = {
      title: form.value.title.trim(),
      // 注意：后端的 <if test="description != null"> 决定了无法把描述置回 NULL，
      // 所以「清空」实际会存成空字符串，展示时按空处理。
      description: form.value.description.trim(),
      startDate: form.value.startDate,
      endDate: form.value.endDate,
    }

    const saved = props.project
      ? await projectStore.update(props.project.id, payload)
      : await projectStore.create(payload)

    toastSuccess(isEdit.value ? '项目已更新' : '项目已创建')
    emit('saved', saved)
    emit('update:open', false)
  } catch (e) {
    // 后端 message 很具体（如「title: 项目名称不能为空」），直接展示在表单里
    error.value = e instanceof Error ? e.message : '保存失败'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog
    :open="open"
    :title="isEdit ? '编辑项目' : '新建项目'"
    :description="isEdit ? '只提交改动后的字段，后端做部分更新' : '创建人自动取当前登录教师，不用选'"
    @update:open="emit('update:open', $event)"
  >
    <form class="space-y-4" @submit.prevent="submit">
      <div class="space-y-1.5">
        <label for="project-title" class="text-xs font-medium">项目名称 <span class="text-destructive">*</span></label>
        <Input id="project-title" v-model="form.title" placeholder="如：2026 春季 Web 实训" />
      </div>

      <div class="space-y-1.5">
        <label for="project-desc" class="text-xs font-medium">项目描述</label>
        <Textarea id="project-desc" v-model="form.description" :rows="3" placeholder="选填，一句话说明实训内容" />
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div class="space-y-1.5">
          <label for="project-start" class="text-xs font-medium">开始日期 <span class="text-destructive">*</span></label>
          <Input id="project-start" v-model="form.startDate" type="date" />
        </div>
        <div class="space-y-1.5">
          <label for="project-end" class="text-xs font-medium">结束日期 <span class="text-destructive">*</span></label>
          <Input id="project-end" v-model="form.endDate" type="date" />
        </div>
      </div>

      <p v-if="error" class="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
        {{ error }}
      </p>

      <div class="flex justify-end gap-2 pt-1">
        <Button variant="outline" :disabled="submitting" @click="emit('update:open', false)">取消</Button>
        <Button type="submit" :disabled="submitting">
          {{ submitting ? '保存中…' : '保存' }}
        </Button>
      </div>
    </form>
  </Dialog>
</template>
