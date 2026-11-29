<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Role, User } from '@/api/types'
import { createUser, updateUser } from '@/api/user'
import { toastSuccess } from '@/utils/toast'
import Button from '@/components/ui/Button.vue'
import Dialog from '@/components/ui/Dialog.vue'
import Input from '@/components/ui/Input.vue'

const props = defineProps<{
  open: boolean
  /** 传了就是编辑，不传是新建 */
  user?: User | null
}>()

const emit = defineEmits<{
  'update:open': [boolean]
  saved: [User]
}>()

interface FormState {
  username: string
  password: string
  role: Role
  realName: string
  phone: string
  email: string
}

const EMPTY: FormState = { username: '', password: '', role: 1, realName: '', phone: '', email: '' }

const form = ref<FormState>({ ...EMPTY })
const submitting = ref(false)
const error = ref('')

const isEdit = computed(() => Boolean(props.user))

const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: 1, label: '学生' },
  { value: 2, label: '教师' },
  { value: 3, label: '管理员' },
]

/**
 * 每次打开都重置。
 * 对话框是常驻组件，只有 open 在变——不重置就会出现「上次的密码还留在新建表单里」。
 * 编辑模式下 password 留空：password 不在 PUT 的可改范围，传了也不会生效。
 */
watch(
  () => props.open,
  (open) => {
    if (!open) return
    error.value = ''
    form.value = props.user
      ? {
          username: props.user.username,
          password: '',
          role: props.user.role,
          realName: props.user.realName ?? '',
          phone: props.user.phone ?? '',
          email: props.user.email ?? '',
        }
      : { ...EMPTY }
  },
  { immediate: true },
)

async function submit(): Promise<void> {
  error.value = ''

  if (!form.value.username.trim()) {
    error.value = '请填写用户名'
    return
  }
  // 新建必须给密码：后端 Create 组 @NotBlank 会 400 并指名 password，
  // 前端先在本地拦，省一次往返
  if (!isEdit.value && !form.value.password) {
    error.value = '请填写初始密码'
    return
  }

  submitting.value = true
  try {
    // 空字符串要转成 null 吗？不需要——后端 update 只处理"传了的字段"，
    // 传空串就是"清空这个字段"，正是用户想要的
    const common = {
      username: form.value.username.trim(),
      role: form.value.role,
      realName: form.value.realName.trim(),
      phone: form.value.phone.trim(),
      email: form.value.email.trim(),
    }

    const saved = props.user
      ? await updateUser(props.user.id, common)
      : await createUser({ ...common, password: form.value.password })

    toastSuccess(isEdit.value ? '用户已更新' : '用户已创建')
    emit('saved', saved)
    emit('update:open', false)
  } catch (e) {
    // 后端原文很具体：「username: 用户名不能为空」「用户名已存在」之类
    error.value = e instanceof Error ? e.message : '保存失败'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog
    :open="open"
    :title="isEdit ? '编辑用户' : '新建用户'"
    :description="
      isEdit ? '密码不在这里改（PUT 不接受 password 字段）' : '这就是注册口：密码会 BCrypt 加密后入库'
    "
    @update:open="emit('update:open', $event)"
  >
    <form class="space-y-4" @submit.prevent="submit">
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="space-y-1.5">
          <label for="user-username" class="text-xs font-medium">
            用户名 <span class="text-destructive">*</span>
          </label>
          <Input id="user-username" v-model="form.username" placeholder="登录用的账号" />
        </div>
        <div v-if="!isEdit" class="space-y-1.5">
          <label for="user-password" class="text-xs font-medium">
            初始密码 <span class="text-destructive">*</span>
          </label>
          <Input id="user-password" v-model="form.password" type="password" placeholder="至少 6 位" />
        </div>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div class="space-y-1.5">
          <label for="user-realname" class="text-xs font-medium">真实姓名</label>
          <Input id="user-realname" v-model="form.realName" placeholder="选填" />
        </div>
        <div class="space-y-1.5">
          <label for="user-role" class="text-xs font-medium">
            角色 <span class="text-destructive">*</span>
          </label>
          <!-- 原生 select：本项目只需要一个三选项的下拉，不值得再抄一个 shadcn Select -->
          <select
            id="user-role"
            v-model.number="form.role"
            class="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option v-for="item in ROLE_OPTIONS" :key="item.value" :value="item.value">
              {{ item.label }}
            </option>
          </select>
        </div>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div class="space-y-1.5">
          <label for="user-phone" class="text-xs font-medium">手机号</label>
          <Input id="user-phone" v-model="form.phone" placeholder="选填" />
        </div>
        <div class="space-y-1.5">
          <label for="user-email" class="text-xs font-medium">邮箱</label>
          <Input id="user-email" v-model="form.email" placeholder="选填" />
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
