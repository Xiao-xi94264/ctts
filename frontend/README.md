# CTTS 前端

校园实训任务管理系统（Campus Training Task System）的前端。
后端在 `../backend`（Spring Boot 3 + MyBatis + JWT），接口契约以 `docs/03-接口文档.md` 为准。

## 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 框架 | Vue 3.5（`<script setup>`） | |
| 构建 | Vite 5 | |
| 语言 | TypeScript 5.6（`strict: true`） | |
| 路由 | Vue Router 4 | history 模式 |
| 状态 | Pinia | |
| 请求 | Axios | 实例 + 双拦截器 |
| 样式 | Tailwind CSS 3 | 颜色走 CSS 变量，不写死色值 |
| 组件 | shadcn-vue | 源码进 `src/components/ui/`，可改 |
| 图标 | lucide-vue-next | |
| 规范 | ESLint（flat config）+ Prettier + vue-tsc | |

## 启动

```bash
# 1. 先起后端（另一个终端）
cd ../backend && mvn spring-boot:run

# 2. 起前端
cd frontend
npm install        # 首次
npm run dev        # http://localhost:5173
```

## 常用命令

```bash
npm run dev        # 开发服务器（5173）
npm run build      # 类型检查 + 生产构建 → dist/
npm run preview    # 预览 dist/
npm run typecheck  # 只做 vue-tsc 类型检查
npm run lint       # ESLint（自动修可修的）
npm run format     # Prettier 格式化 src/
```

## 三个硬约定（违反会直接 404）

1. **后端有 `/api` 前缀，Vite proxy 绝不能写 `rewrite`。**
   见 `vite.config.ts`：`'/api' → http://localhost:8080` 原样透传。
   写了 rewrite 会把 `/api` 剥掉，请求变成 `/users/login`，后端 404。

2. **请求路径写成相对形式 `/api/...`，不要写 `http://localhost:8080`。**
   一旦写死主机，构建产物换环境就失效。

3. **登录响应是 `data.user`，不是 `data.userInfo`；角色是数字 `1/2/3`，不是 `'student'/'teacher'`。**
   这是课件示例与真实后端的差异，详见 `docs/08-前端设计规划.md` 第 5.1 节（共 8 处）。

## 目录

```
src/
├── api/            # 一个业务域一个文件；types.ts 放全部后端契约类型
├── components/
│   ├── ui/         # shadcn-vue 组件（源码可改）
│   ├── layout/     # AppLayout 等骨架组件
│   └── business/   # TaskCard / StatusBadge / EmptyState 等业务组件
├── composables/    # useAsync / usePagination / useRole
├── lib/utils.ts    # cn()
├── router/         # 路由表 + meta 类型扩展
├── stores/         # Pinia
├── utils/          # request.ts（axios）+ format.ts（枚举映射）
└── views/          # 页面，与路由一一对应
```

## 当前进度

**P0 骨架已完成**：布局、路由、Tailwind、别名、代理、ESLint/Prettier 全部就绪，页面为占位。
后续阶段见 `docs/08-前端设计规划.md` 第 7 节。
