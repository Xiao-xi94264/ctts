<script setup lang="ts">
import { computed } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { cn } from '@/lib/utils'
import Button from './Button.vue'

/**
 * 分页条。
 * total 来自后端 `PageVO.total`（满足条件的总条数，不是本页条数），
 * 总页数只能用它算：ceil(total / pageSize)。
 */
const props = withDefaults(
  defineProps<{
    page: number
    pageSize: number
    total: number
    disabled?: boolean
  }>(),
  { disabled: false },
)

const emit = defineEmits<{ 'update:page': [number] }>()

const totalPages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))

/** 最多 5 个页码，围绕当前页滑动 */
const pageItems = computed(() => {
  const count = totalPages.value
  if (count <= 5) return Array.from({ length: count }, (_, i) => i + 1)
  const start = Math.min(Math.max(props.page - 2, 1), count - 4)
  return Array.from({ length: 5 }, (_, i) => start + i)
})

function go(next: number): void {
  if (props.disabled) return
  const target = Math.min(Math.max(next, 1), totalPages.value)
  if (target !== props.page) emit('update:page', target)
}
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-3">
    <p class="text-xs text-muted-foreground">
      共 <span class="font-medium text-foreground">{{ total }}</span> 条 · 第
      <span class="font-medium text-foreground">{{ page }}</span> / {{ totalPages }} 页
    </p>

    <div class="flex items-center gap-1">
      <Button variant="outline" size="sm" :disabled="disabled || page <= 1" @click="go(page - 1)">
        <ChevronLeft class="size-4" />
        上一页
      </Button>

      <button
        v-for="item in pageItems"
        :key="item"
        type="button"
        :disabled="disabled"
        :class="
          cn(
            'h-8 min-w-8 rounded-md px-2 text-xs transition-colors',
            item === page
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
          )
        "
        @click="go(item)"
      >
        {{ item }}
      </button>

      <Button
        variant="outline"
        size="sm"
        :disabled="disabled || page >= totalPages"
        @click="go(page + 1)"
      >
        下一页
        <ChevronRight class="size-4" />
      </Button>
    </div>
  </div>
</template>
