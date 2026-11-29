# CTTS — 校园实训任务管理系统

Campus Training Task System。一个贯穿 Java Web 课程全程的教学项目：
**教师建项目、下发任务、评审学生提交；学生在项目中提交作业、回看评审结果；管理员管理账号**。
单体仓库（Monorepo），前后端版本天然对应。

| | |
|---|---|
| 后端 | Java 17 · Spring Boot 3 · MyBatis · MySQL 8 · JWT |
| 前端 | Vue 3 · TypeScript（strict）· Vite · Pinia · Tailwind · motion-v |
| 测试 | 后端 126 条（JUnit + MockMvc）；前端三角色主流程 e2e |
| 文档 | `docs/` 目录，7 份，接口契约与决策记录齐全 |

## 快速启动

```bash
# 后端（8080，需本地 MySQL，库名与账号见 backend/src/main/resources/application.yaml）
cd backend && mvn spring-boot:run

# 前端（5173，/api 自动代理到 8080）
cd frontend && npm install && npm run dev
```

演示账号（密码均为 `123456`）：

| 用户名 | 角色 |
|---|---|
| `zhaoliu` | 学生 |
| `teacher_wang` | 教师 |
| `admin` | 管理员 |

## 生产部署

```bash
cd frontend && npm run build && npm run preview   # 本地演示生产产物（单进程，含 API 代理）
```

服务器部署用 `deploy/nginx.conf`：静态托管 `dist/` + 反向代理 `/api`。
注意 `proxy_pass` **不带末尾斜杠**（后端有 `/api` context-path，带斜杠会剥掉它导致全站 404）。

## Docker 部署（三容器）

```bash
docker compose up -d --build     # MySQL + 后端 + 前端(Nginx)
# 前端：http://localhost:8081   后端：http://localhost:8080/api
```

- 首次启动自动执行 `deploy/init.sql`（五张表 + 演示数据，账号可直接登录）
- 容器间用服务名通信（`mysql` / `backend`），后端等 MySQL 健康检查通过才启动，
  前端再等后端健康检查通过——否则开屏第一下请求会被反代成 502
- 注意：80 被 Steam++ 占用故前端映射 8081；运行前需停掉本地 8080 的后端
- 前端 Nginx 的 `proxy_pass http://backend:8080;` 同样**不带斜杠**
- 构建走国内源（`backend/settings.xml` 阿里云 Maven + npm 用 npmmirror），
  直连 Maven Central 实测只有 3~7 kB/s，构建跑不完

已实测跑通（2026-11-29）：构建 4 分钟，镜像后端 423 MB / 前端 103 MB，
四步验证全过（含经 Nginx 反代登录、深链接刷新、数据卷 `down` 后数据仍在）。

完整说明（镜像分层、Compose 决策、排障表、生产安全项）见 `docs/09-Docker容器化部署.md`。

## 目录

```
├── backend/           # Spring Boot 后端（v1.1）
├── frontend/          # Vue 3 前端（P0～P5 全部完成）
├── deploy/            # 部署配置（nginx.conf、Docker 初始化脚本 init.sql）
├── docker-compose.yml # 三容器编排：MySQL + 后端 + 前端
└── docs/              # 设计文档与接口契约
    ├── 01-需求分析.md
    ├── 02-数据库设计.md
    ├── 03-接口文档.md       # 32 个接口 + 实测样例 + 决策记录 D1～D24
    ├── 06-项目全景关系.md
    ├── 07-后端完成状态.md
    ├── 08-前端设计规划.md   # 技术选型、阶段实施记录（含每阶段实测）
    ├── 09-Docker容器化部署.md
    └── screenshots/         # 三角色主流程截图
```

## 业务链与数据

```
sys_user ─1:N→ training_project ─1:N→ task ─1:N→ task_submission ─1:1→ task_review
```

五张表、六个业务模块（用户 → 项目 → 任务 → 提交 → 评审 → 统计），
权限由 JWT + 角色拦截器（`@RequireRole`）控制，评审与提交状态的联动在同一事务内完成。

## 学习路径

这个仓库按「双循环」推进：外循环按业务模块，内循环固定工序
（实体 → Controller → 数据库 → MyBatis → 分层 → 权限/事务 → 测试）。
git log 的每个提交对应一个可验收的功能切片，接口契约的每处变更都登记在 `docs/03` 第 10 节（D1～D24）。
