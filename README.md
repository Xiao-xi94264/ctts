# CTTS — 校园实训任务管理系统

Campus Training Task System。一个贯穿 Java Web 课程全程的教学项目：
**教师建项目、下发任务、评审学生提交；学生在项目中提交作业、回看评审结果；管理员管理账号**。
单体仓库（Monorepo），前后端版本天然对应。

| | |
|---|---|
| 后端 | Java 17 · Spring Boot 3 · MyBatis · MySQL 8 · JWT · Knife4j |
| 前端 | Vue 3 · TypeScript（strict）· Vite · Pinia · Tailwind · motion-v |
| 测试 | 后端 126 条 / 23 个测试类（JUnit + MockMvc）；前端三角色主流程手工 e2e |
| 部署 | 本地双进程 · 局域网演示 · Docker 三容器（Nginx + 后端 + MySQL） |
| 文档 | `docs/01`~`docs/09`，接口契约 32 个 + 决策记录 D1～D24 全关闭 |

## 快速启动

### 方式一：本地双进程（改代码时用）

```bash
# 后端（8080，需本地 MySQL，库名与账号见 backend/src/main/resources/application.yaml）
cd backend && mvn spring-boot:run

# 前端（5173，/api 自动代理到 8080）
cd frontend && npm install && npm run dev
```

### 方式二：局域网演示（iPad / 手机访问）

Vite 默认只监听 `localhost`，必须显式放开网卡：

```bash
cd frontend && npm run dev -- --host 0.0.0.0
```

平板访问 `http://<电脑局域网IP>:5173` 即可。**只放行 5173**——页面里的 `/api` 是平板发到电脑 5173、再由 Vite 转发给本机 8080，8080 不需要对局域网开放。
排障清单（网卡 IP / 防火墙 / 同网段）见 `docs/08` 第 8.1.1 节。

### 方式三：Docker 三容器（最接近真实部署）

```bash
docker compose up -d --build
# 前端：http://localhost:8081   后端：http://localhost:8080/api
```

详见下方「Docker 部署」。

演示账号（密码均为 `123456`）：

| 用户名 | 角色 |
|---|---|
| `zhaoliu` | 学生 |
| `teacher_wang` | 教师 |
| `admin` | 管理员 |

## 生产部署（非容器）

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

- 首次启动自动执行 `deploy/init.sql`（六张表 + 演示数据，账号可直接登录）
- 容器间用服务名通信（`mysql` / `backend`），后端等 MySQL 健康检查通过才启动，
  前端再等后端健康检查通过——否则开屏第一下请求会被反代成 502
- 注意：80 被 Steam++ 占用故前端映射 8081；运行前需停掉本地 8080 的后端
- 前端 Nginx 的 `proxy_pass http://backend:8080;` 同样**不带斜杠**
- 构建走国内源（`backend/settings.xml` 阿里云 Maven + npm 用 npmmirror），
  直连 Maven Central 实测只有 3~7 kB/s，构建跑不完

已实测跑通（2026-11-29）：构建 4 分钟，镜像后端 423 MB / 前端 103 MB，
四步验证全过（含经 Nginx 反代登录、深链接刷新、数据卷 `down` 后数据仍在）。

完整说明（镜像分层、Compose 决策、排障表、生产安全项）见 [`docs/09-Docker容器化部署.md`](docs/09-Docker容器化部署.md)。

## 推送与网络

校园网 DNS 对 `github.com` 直接返回 `Query refused`（域名的 IP 本身是通的），普通 `git push` 必然失败。仓库根提供脚本：

```bash
bash scripts/push.sh                  # 推当前分支到 origin
bash scripts/push.sh master v1.3      # 推指定 ref（自动补 origin）
bash scripts/push.sh -h               # 帮助
```

脚本做的事：清掉代理环境变量 → 用 4 个公共 DNS 现查候选 IP → 逐个实测 HTTPS 连通性 → 用 git 的 `http.curloptResolve` 把域名钉到可用 IP 推送 → **失败自动换下一个 IP 重试**。

两条经验：

- **不要把 `http.curloptResolve` 写进全局配置**——GitHub 的 IP 会漂移，而且实测连通性抖动很大（同一 IP 可能刚返回 200、几秒后被 reset），写死之后会反向卡住
- 必须显式 `unset http_proxy/https_proxy`，本机若开着只放行国内站点的代理，会直接拒绝 GitHub

## 目录

```
├── backend/           # Spring Boot 后端（v1.1）
│   ├── src/           # 48 个 Java 类 + 7 个 Mapper XML
│   ├── Dockerfile     # 两段式：Maven 构建 → JRE 运行（非 root）
│   └── settings.xml   # 国内 Maven 镜像
├── frontend/          # Vue 3 前端（P0～P5 全部完成）
│   ├── src/           # 13 个视图 + 8 个 store + 7 个 api 模块
│   ├── Dockerfile     # 两段式：Node 构建 → Nginx 托管
│   └── nginx.docker.conf  # 容器内反代（try_files 回退 + /api 透传）
├── deploy/            # 非容器部署配置（nginx.conf）+ 数据库初始化（init.sql）
├── scripts/           # push.sh：绕过校园网 DNS 的推送脚本
├── docker-compose.yml # 三容器编排：MySQL + 后端 + 前端
├── .gitattributes     # *.sh 强制 LF，防止 Windows 检出后 shebang 失效
└── docs/              # 设计文档与交付记录
    ├── 01-需求与业务设计.md
    ├── 02-数据库设计.md
    ├── 03-接口文档.md            # 32 个接口 + 实测样例 + 决策记录 D1～D24
    ├── 04-重构笔记.md            # 5 条重构记录（学习价值最高）
    ├── 05-学习日志.md            # 按课次记「卡点 → 解决」
    ├── 06-项目全景关系.md        # 注解登记表（40 种）+ 全局关系
    ├── 07-进度完成汇报.md        # 终版交付统计与质量检查
    ├── 08-前端设计规划.md        # 技术选型 + P0～P5 阶段实测
    ├── 09-Docker容器化部署.md    # 架构、差异、实测、排障
    └── screenshots/             # 三角色主流程截图（8 张）
```

## 业务链与数据

```
sys_user ─1:N→ training_project ─1:N→ task ─1:N→ task_submission ─1:1→ task_review
                     └─1:N→ project_member（成员关系，提交率的分母）
```

六张表、六个业务模块（用户 → 项目 → 任务 → 提交 → 评审 → 统计），
权限由 JWT + 角色拦截器（`@RequireRole`）控制，评审与提交状态的联动在同一事务内完成，
删除走 `deleted` 列的逻辑删除。

## 学习路径

这个仓库按「双循环」推进：外循环按业务模块，内循环固定工序
（实体 → Controller → 数据库 → MyBatis → 分层 → 权限/事务 → 测试）。
git log 的每个提交对应一个可验收的功能切片，接口契约的每处变更都登记在 [`docs/03`](docs/03-接口文档.md) 第 10 节（D1～D24，已全部关闭）。

## 质量基线

| 项 | 现状 |
|---|---|
| 自动化测试 | 126 条全绿，`cd backend && mvn test` 一键回归，不污染库 |
| 接口 | 32 个，全部 `Result{code,message,data}` 包装，状态码与 body 的 code 对齐 |
| 接口文档 | Knife4j 在线调试：`http://localhost:8080/api/doc.html` |
| 已知遗留 | JWT 密钥与数据库密码明文在 `application.yaml`（课程作业本地运行，已评估接受；公网部署前必须外置并轮换） |
