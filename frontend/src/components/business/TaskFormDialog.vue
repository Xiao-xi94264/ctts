<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Task } from '@/api/types'
import { useTaskStore } from '@/stores/task'
import { toBackendDateTime, toLocalInput } from '@/utils/format'
import { toastSuccess } from '@/utils/toast'
import Button from '@/components/ui/Button.vue'
import Dialog from '@/components/ui/Dialog.vue'
import Input from '@/components/ui/Input.vue'
import Textarea from '@/components/ui/Textarea.vue'

const props = defineProps<{
  open: boolean
  /** 新建时必须给：任务归属在创建时定死，之后不可改 */
  projectId: number
  task?: Task | null
}>()

const emit = defineEmits<{
  'update:open': [boolean]
  saved: [Task]
}>()

const taskStore = useTaskStore()

const form = ref({ title: '', description: '', deadline: '', totalScore: 100 })
const submitting = ref(false)
const error = ref('')

const isEdit = computed(() => Boolean(props.task))

watch(
  () => props.open,
  (open) => {
    if (!open) return
    error.value = ''
    form.value = props.task
      ? {
          title: props.task.title,
          description: props.task.description ?? '',
          // 'yyyy-MM-dd HH:mm:ss' → 'yyyy-MM-ddTHH:mm'，否则 <input type="datetime-local"> 不认
          deadline: toLocalInput(props.task.deadline),
          totalScore: props.task.totalScore,
        }
      : { title: '', description: '', deadline: '', totalScore: 100 }
  },
  { immediate: true },
)

async function submit(): Promise<void> {
  error.value = ''

  if (!form.value.title.trim()) {
    error.value = '请填写任务标题'
    return
  }
  if (!form.value.deadline) {
    error.value = '请选择截止时间'
    return
  }
  if (!Number.isFinite(form.value.totalScore) || form.value.totalScore <= 0) {
    error.value = '满分必须是大于 0 的数字'
    return
  }

  submitting.value = true
  try {
    // 关键：转成 'yyyy-MM-dd HH:mm:ss'。直接传 datetime-local 的 T 格式会 400（D3）
    const deadline = toBackendDateTime(form.value.deadline)

    const saved = props.task
      ? await taskStore.update(props.task.id, {
          title: form.value.title.trim(),
          description: form.value.description.trim(),
          deadline,
          totalScore: form.value.totalScore,
        })
      : await taskStore.create({
          projectId: props.projectId,
          title: form.value.title.trim(),
          description: form.value.description.trim(),
          deadline,
          totalScore: form.value.totalScore,
        })

    toastSuccess(isEdit.value ? '任务已更新' : '任务已创建')
    emit('saved', saved)
    emit('update:open', false)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '保存失败'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog
    :open="open"
    :title="isEdit ? '编辑任务' : '新建任务'"
    :description="isEdit ? '项目归属不可更改' : '截止时间按 yyyy-MM-dd HH:mm 填写，提交时会补秒'"
    @update:open="emit('update:open', $event)"
  >
    <form class="space-y-4" @submit.prevent="submit">
      <div class="space-y-1.5">
        <label for="task-title" class="text-xs font-medium">任务标题 <span class="text-destructive">*</span></label>
        <Input id="task-title" v-model="form.title" placeholder="如：完成登录接口联调" />
      </div>

      <div class="space-y-1.5">
        <label for="task-desc" class="text-xs font-medium">任务说明</label>
        <Textarea id="task-desc" v-model="form.description" :rows="3" placeholder="选填，写清要求与验收标准" />
      </div>

      <div class="grid gap-3 sm:grid-cols-[1fr_8rem]">
        <div class="space-y-1.5">
          <label for="task-deadline" class="text-xs font-medium">截止时间 <span class="text-destructive">*</span></label>
          <Input id="task-deadline" v-model="form.deadline" type="datetime-local" />
        </div>
        <div class="space-y-1.5">
          <label for="task-score" class="text-xs font-medium">满分</label>
          <Input id="task-score" v-model.number="form.totalScore" type="number" min="1" />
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
