<script setup lang="ts">
import { useRoute } from 'vue-router'

/**
 * 占位页：所有尚未实现的模块共用这一个组件。
 * 好处是路由表先立起来，菜单可以点、不会 404，
 * 每实现一个真实页面，把它在路由表里换掉即可。
 */
const route = useRoute()
</script>

<template>
  <div class="mx-auto max-w-2xl rounded-lg border border-dashed bg-card p-10 text-center">
    <h2 class="text-base font-medium">{{ route.meta.title ?? '页面' }}</h2>
    <p class="mt-2 text-sm text-muted-foreground">
      该模块尚未实现，会在后续阶段填充。
    </p>
    <p class="mt-1 font-mono text-xs text-muted-foreground">path: {{ route.path }}</p>
  </div>
</template>
