<script setup lang="ts">
import { Inbox } from 'lucide-vue-next'

/**
 * 空态。
 * 四态约定（loading / error / empty / data）里的 empty 一项：
 * 「没有数据」和「出错」必须长得不一样，否则用户会一直刷新。
 */
withDefaults(
  defineProps<{
    title: string
    description?: string
  }>(),
  { description: '' },
)
</script>

<template>
  <div class="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-card px-6 py-12 text-center">
    <Inbox class="size-8 text-muted-foreground/60" />
    <p class="text-sm font-medium">{{ title }}</p>
    <p v-if="description" class="max-w-md text-xs text-muted-foreground">{{ description }}</p>
    <div class="mt-2">
      <slot />
    </div>
  </div>
</template>
