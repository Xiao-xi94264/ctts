import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './style.css'

const app = createApp(App)

// 顺序有意义：先装 Pinia 再装 router，这样路由守卫里能直接用 store
app.use(createPinia())
app.use(router)

app.mount('#app')
