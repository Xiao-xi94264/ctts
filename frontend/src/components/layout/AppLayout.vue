<script setup lang="ts">
import { RouterView, useRoute } from 'vue-router'
import { AnimatePresence, motion } from 'motion-v'
import AppHeader from '@/components/layout/AppHeader.vue'
import AppSidebar from '@/components/layout/AppSidebar.vue'

const route = useRoute()
</script>

<template>
  <div class="flex min-h-screen bg-muted/40">
    <AppSidebar />

    <div class="flex min-w-0 flex-1 flex-col">
      <AppHeader />

      <main class="min-w-0 flex-1 overflow-auto p-6">
        <RouterView v-slot="{ Component }">
          <!-- 页面切换：淡入 + 上移 8px（P5 从手写 CSS 换成 motion-v）。
               key 用路由名——同一页面内换参数不会整页重放动画；
               mode="wait" 保证旧页退完新页再进，两页不会同屏叠影。 -->
          <AnimatePresence mode="wait">
            <motion.div
              :key="route.name"
              :initial="{ opacity: 0, y: 8 }"
              :animate="{ opacity: 1, y: 0 }"
              :exit="{ opacity: 0 }"
              :transition="{ duration: 0.25, ease: 'easeOut' }"
            >
              <component :is="Component" />
            </motion.div>
          </AnimatePresence>
        </RouterView>
      </main>
    </div>
  </div>
</template>
