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
| 分栏 | splitpanes 4 | 只有评审工作台用 |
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
│   ├── layout/     # AppLayout / AppHeader / AppSidebar
│   └── business/   # ProjectFormDialog / TaskFormDialog
├── lib/utils.ts    # cn()
├── router/         # 路由表 + meta 类型扩展（title / requiresAuth / roles）
├── stores/         # Pinia：user / app / project / task / submission / review
├── utils/          # request.ts、format.ts、toast.ts、session.ts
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

**P4 管理与统计已完成**（P0～P3 齐备，仅剩 P5 打磨与交付）：

| 功能 | 状态 |
|---|---|
| 登录 / JWT / 路由守卫 / 角色菜单 | ✅ |
| 项目列表：搜索、卡片与表格切换、新建/编辑/删除、400 守卫提示 | ✅ |
| 任务列表：分页（10/20/50）、跨项目切换、新建/编辑/删除 | ✅ |
| 任务详情：截止状态、满分、404 态 | ✅ |
| 提交成果：提交与改交共用一页、预填、空内容校验、截止提醒 | ✅ |
| 我的提交：状态与分数、查看评分、修改、撤回（级联删评审提示） | ✅ |
| 评审工作台：左右分栏（宽度持久化）、待评审/已评审切换、评分与评语、改分、删除评审 | ✅ |
| 评审详情：学生看自己收到的评分、403/404 分别给页面 | ✅ |
| 成员管理：双栏拖拽（vue-draggable-plus）+ 行尾按钮、搜索（搜索时禁拖）、只读视图、失败自动回滚 | ✅ |
| 统计看板：一项目一卡片（四数字 + 提交率进度条 + 平均分 SVG 环形）、汇总卡、按需关注排序、null 显示「—」 | ✅ |
| 用户管理：角色筛选、新建/编辑/启停/逻辑删除、不能操作自己 | ✅ |

完整阶段划分见 `docs/08-前端设计规划.md` 第 7 节（含各阶段实测记录与关键决策）。

### 两个容易被忽略的前端约定（P2）

- **日期要转格式**：`<input type="datetime-local">` 给的是 `2026-05-01T18:00`，后端只认 `2026-05-01 18:00:00`。统一走 `utils/format.ts` 的 `toBackendDateTime()` / `toLocalInput()`。
- **分页列表不要手工拼**：增删改后调 `taskStore.invalidate()` 再 `fetchPage`，不要往 `list` 里 push。分页边界（当前页是否已满、要不要跳最后一页）手工算必然和服务端不一致。

### 两个 P4 才出现的约定

- **拖拽以服务端为唯一真相源**：拖拽成功/失败都走 `rebuild()` 从 store 重算两栏，不在 onAdd 里手工增删数组。`onAdd` 定位被拖行用 `evt.item.dataset.userId`，**不用 `newIndex` 当数组下标**——那是 DOM 位置，v-model 同步时机在库内部，实测会把别的学生加进项目。
- **null 不是 0**：统计的 `submitRate`（分母为 0）与 `avgScore`（无评审）后端返回 null，前端必须显式判空显示「—」，丢进算式就是 `NaN%`。

### 两个 P3 才出现的约定

- **提交状态是后端事务的镜像**：`POST /reviews` 会在同一个事务里把 `task_submission.status` 改成 2，`DELETE /reviews/{id}` 会退回 1。前端必须跟着调 `submissionStore.applyStatus()`，**且只能跟随接口结果，不能自己推断**（"有评分所以是 2" 在并发下会算错）。这一调用放在视图里，因为两个 store 互相 import 会成环。
- **评分上限只能前端卡**：后端 `task_review.score` 是 `INT NOT NULL`，没有范围校验，传 999 也能落库。评审页必须显示「本任务满分」并按它校验。
