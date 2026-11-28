<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import { X } from 'lucide-vue-next'

/**
 * 受控对话框：open 由父组件持有，关闭只能通过 update:open 事件。
 * 不引 reka-ui 这类无头库——本项目只需要「遮罩 + Esc 关闭 + 锁滚动」这三件事。
 */
const props = withDefaults(
  defineProps<{
    open: boolean
    title?: string
    description?: string
    /** 内容宽度，默认 max-w-lg */
    width?: string
  }>(),
  { width: 'max-w-lg' },
)

const emit = defineEmits<{ 'update:open': [boolean] }>()

function close(): void {
  emit('update:open', false)
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') close()
}

watch(
  () => props.open,
  (open) => {
    document.body.style.overflow = open ? 'hidden' : ''
    if (open) window.addEventListener('keydown', onKeydown)
    else window.removeEventListener('keydown', onKeydown)
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  document.body.style.overflow = ''
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="dialog">
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
        @click.self="close"
      >
        <div
          role="dialog"
          aria-modal="true"
          :class="['w-full rounded-lg border bg-card p-5 text-card-foreground shadow-lg', width]"
        >
          <div class="mb-4 flex items-start justify-between gap-4">
            <div class="min-w-0">
              <h2 class="text-base font-semibold">{{ title }}</h2>
              <p v-if="description" class="mt-1 text-xs text-muted-foreground">{{ description }}</p>
            </div>
            <button
              type="button"
              class="rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              aria-label="关闭"
              @click="close"
            >
              <X class="size-4" />
            </button>
          </div>
          <slot />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.dialog-enter-active,
.dialog-leave-active {
  transition: opacity 0.15s ease;
}
.dialog-enter-from,
.dialog-leave-to {
  opacity: 0;
}
</style>
