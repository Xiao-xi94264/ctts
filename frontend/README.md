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
| 动效 | motion-v 2 | 页面切换淡入上移；`AnimatePresence` + `motion.div` |
| 分栏 | splitpanes 4 | 只有评审工作台用 |
| 拖拽 | vue-draggable-plus 0.6 | 只有成员管理用（SortableJS 封装） |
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

**用 iPad / 手机访问（同一 Wi-Fi）**：Vite 默认只监听 localhost，必须加 `--host`：

```bash
npm run dev -- --host 0.0.0.0
# 然后访问 http://<电脑局域网IP>:5173
```

平板只需要 5173 一个端口——`/api` 请求由电脑上的 Vite 转发给本机 8080，不用开放 8080。
排障顺序：`netstat -ano | grep :5173` 确认是 `0.0.0.0` → iPad 与电脑同网段 → 防火墙放行 `node.exe`（公用网络）。
详见 `docs/08-前端设计规划.md` 8.1.1。

## 常用命令

```bash
npm run dev        # 开发服务器（5173）
npm run build      # 类型检查 + 生产构建 → dist/
npm run preview    # 预览 dist/（4173）
npm run typecheck  # 只做 vue-tsc 类型检查
npm run lint       # ESLint（自动修可修的）
npm run format     # Prettier 格式化 src/
```

## 生产部署

```bash
npm run build && npm run preview
# → http://localhost:4173，单进程跑生产产物，/api 自动代理到 8080
```

`vite preview` **会继承 dev 的 proxy 配置**（本仓库实测通过：登录接口、history 回退都正常），
所以本地演示生产产物不需要 Nginx。

真正的服务器部署用 Nginx，配置已写好：`../deploy/nginx.conf`。
最关键的一行是 `proxy_pass http://127.0.0.1:8080;` **不带末尾斜杠**——后端有 `/api` 前缀，
带斜杠会剥掉它，线上全部 404。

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

## 进度（P0～P5 全部完成，2026-11-29）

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
| P5：motion-v 页面切换动效、列表增删过渡（评审/项目/我的提交）、D23 修复（评审显示学生真实姓名）、生产构建 + 部署验证、三角色主流程截图 | ✅ |

界面截图在 `../docs/screenshots/`（三角色主流程，跑在生产构建产物上）。

完整阶段划分见 `docs/08-前端设计规划.md` 第 7 节（含各阶段实测记录与关键决策）。

### 两个容易被忽略的前端约定（P2）

- **日期要转格式**：`<input type="datetime-local">` 给的是 `2026-05-01T18:00`，后端只认 `2026-05-01 18:00:00`。统一走 `utils/format.ts` 的 `toBackendDateTime()` / `toLocalInput()`。
- **分页列表不要手工拼**：增删改后调 `taskStore.invalidate()` 再 `fetchPage`，不要往 `list` 里 push。分页边界（当前页是否已满、要不要跳最后一页）手工算必然和服务端不一致。

### P5 的动效约定

- **页面切换用 motion-v**（`AnimatePresence mode="wait"` + `motion.div`，淡入 + 上移 8px + 250ms），key 是 `route.name`——同一页面换参数不会重放动画。列表增删用**内置 `TransitionGroup`**（纯 CSS 类），成员管理除外：SortableJS 自己管 DOM，套 TransitionGroup 会打架。
- **动效三个落点就够**：页面切换、列表增删退场、（拖拽的 ghost 态）。骨架屏到内容的过渡没有做——页面级动画已覆盖首屏观感，骨架替换只发生在手动刷新，不值得加代码。

### 两个 P4 才出现的约定

- **拖拽以服务端为唯一真相源**：拖拽成功/失败都走 `rebuild()` 从 store 重算两栏，不在 onAdd 里手工增删数组。`onAdd` 定位被拖行用 `evt.item.dataset.userId`，**不用 `newIndex` 当数组下标**——那是 DOM 位置，v-model 同步时机在库内部，实测会把别的学生加进项目。
- **null 不是 0**：统计的 `submitRate`（分母为 0）与 `avgScore`（无评审）后端返回 null，前端必须显式判空显示「—」，丢进算式就是 `NaN%`。

### 两个 P3 才出现的约定

- **提交状态是后端事务的镜像**：`POST /reviews` 会在同一个事务里把 `task_submission.status` 改成 2，`DELETE /reviews/{id}` 会退回 1。前端必须跟着调 `submissionStore.applyStatus()`，**且只能跟随接口结果，不能自己推断**（"有评分所以是 2" 在并发下会算错）。这一调用放在视图里，因为两个 store 互相 import 会成环。
- **评分上限只能前端卡**：后端 `task_review.score` 是 `INT NOT NULL`，没有范围校验，传 999 也能落库。评审页必须显示「本任务满分」并按它校验。
