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

## 演示账号

三个角色各一个，密码均为 `123456`（登录页有一键填充按钮）：

| 用户名 | 角色 | 说明 |
|---|---|---|
| `zhaoliu` | 学生(1) | 菜单 4 项：工作台 / 项目 / 任务 / 我的提交 |
| `teacher_wang` | 教师(2) | 菜单 5 项：多「评审」「统计看板」 |
| `admin` | 管理员(3) | 菜单 5 项：多「用户管理」「统计看板」 |

## 认证机制（P1）

| 环节 | 实现 |
|---|---|
| token 存储 | `localStorage` 的 `ctts-token`，拦截器统一加 `Authorization: Bearer` |
| 登录态判断 | token **与** 用户信息同时存在才算登录（只判 token 会掉进"有令牌没身份"的中间态） |
| 启动校验 | 有 token 时用 `GET /users/{id}` 换一次最新用户信息，伪造/过期 token 立刻 401 显形 |
| 401 处理 | 拦截器清 token → 派发 `ctts:unauthorized` 事件 → `main.ts` 清 store、提示原因、跳登录页 |
| 401 例外 | 登录接口本身的 401 是「用户名或密码错误」，只显示在表单里，不触发全局踢人 |
| 403 处理 | 只 toast 提示，不跳转（角色/归属不对，身份本身有效） |
| 路由守卫 | 未登录 → 登录页并记住 `redirect`；角色不符 → 提示后回工作台 |

## 当前进度

**P2 项目与任务已完成**（P0 骨架 / P1 认证齐备）：

| 功能 | 状态 |
|---|---|
| 登录 / JWT / 路由守卫 / 角色菜单 | ✅ |
| 项目列表：搜索、卡片与表格切换、新建/编辑/删除、400 守卫提示 | ✅ |
| 任务列表：分页（10/20/50）、跨项目切换、新建/编辑/删除 | ✅ |
| 任务详情：截止状态、满分、404 态 | ✅ |
| 我的提交 / 评审 / 成员 / 统计 / 用户管理 | ⬜ P3、P4 |

完整阶段划分见 `docs/08-前端设计规划.md` 第 7 节（含 P2 的实测记录与四个关键决策）。

### 两个容易被忽略的前端约定（P2）

- **日期要转格式**：`<input type="datetime-local">` 给的是 `2026-05-01T18:00`，后端只认 `2026-05-01 18:00:00`。统一走 `utils/format.ts` 的 `toBackendDateTime()` / `toLocalInput()`。
- **分页列表不要手工拼**：增删改后调 `taskStore.invalidate()` 再 `fetchPage`，不要往 `list` 里 push。分页边界（当前页是否已满、要不要跳最后一页）手工算必然和服务端不一致。
