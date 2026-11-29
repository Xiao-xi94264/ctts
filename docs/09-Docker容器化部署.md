# 09 · Docker 容器化部署

> 对应课程《Docker 云容器与管理技术》第 07 课（多阶段构建）、第 11 课（Compose 多容器编排）、
> 第 23 课（综合项目实践）。课程示例项目就是 CTTS，本文记录本项目落地时与其的**一致处与有意差异**。
>
> 最后更新：2026-11-30（项目收尾）
>
> **当前状态：已完成并实跑通过。** 三容器 `docker compose up -d` 起得来，四步验证全过；
> 本文第 6 节是实测记录，第 7 节是排障表，第 9 节是收尾与演进建议。

---

## 1. 目标形态

```
宿主机
├── :8081  ctts-frontend (nginx:alpine)
│            ├── 静态文件 /usr/share/nginx/html（前端 dist）
│            └── /api/ 反代 → http://backend:8080
├── :8080  ctts-backend  (eclipse-temurin:17-jre-alpine)
│            ├── 胖 jar（多阶段构建产物）
│            └── 连库 host=mysql（Compose 网络 DNS）
└── (不映射) ctts-mysql  (mysql:8.0)
             ├── 数据卷 ctts-mysql-data → /var/lib/mysql
             └── 首次启动执行 init.sql（5 表 + 演示数据）
```

网络：`ctts-network`（bridge）；容器间用**服务名**互相访问。

---

## 2. 文件清单与职责

| 文件 | 职责 |
|---|---|
| `docker-compose.yml`（根） | 三服务编排：依赖顺序、网络、卷、环境变量、端口 |
| `backend/Dockerfile` | 多阶段：`maven:3.8-openjdk-17` 编译 → `eclipse-temurin:17-jre-alpine` 运行 |
| `backend/.dockerignore` | 排除 `target/`、`.git`、IDE 文件，缩小构建上下文 |
| `backend/settings.xml` | Maven 镜像（阿里云）。容器内直连 Central 只有 3~7 kB/s，必须换源 |
| `frontend/Dockerfile` | 多阶段：`node:22-alpine` 构建 → `nginx:alpine` 托管 |
| `frontend/nginx.docker.conf` | 容器内 Nginx：history 回退 + `/api/` 反代到 `backend:8080` |
| `frontend/.dockerignore` | 排除 `node_modules/`、`dist/` |
| `deploy/init.sql` | 五张表 DDL + 演示数据（mysqldump 导出，密码为 BCrypt） |
| `backend/src/main/resources/application.yaml` | 数据源改为 `${DB_HOST:localhost}` 等占位符 |

---

## 3. 与课程第 11 课示例的差异（都是本项目实测撞出来的）

| 项 | 课程示例 | 本项目 | 原因 |
|---|---|---|---|
| **`proxy_pass` 末尾斜杠** | `http://backend:8080/`（带斜杠） | **不带斜杠** `http://backend:8080` | 本项目后端有 `context-path: /api`。带斜杠时 Nginx 会剥掉匹配的 `/api/`，请求变 `/users/login` → **全站 404**。这是 D1 决策的直接后果 |
| **前端端口** | `80:80` | `8081:80` | 本机 80 被 Steam++ 加速器占用（实测 `netstat` 确认） |
| **MySQL 端口** | `3306:3306` | **不映射** | 宿主机已有本地 MySQL 占用 3306；容器间走内部网络，无需对宿主机暴露。要外部连再加 `13306:3306` |
| **数据库连接** | 硬编码 `MYSQL_HOST` 到 Spring | `application.yaml` 用 `${DB_HOST:localhost}` 占位符 | 同一份代码本地开发与容器运行共存；镜像不含环境配置 |
| **init.sql** | 示例的玩具 `users` 表 | mysqldump 导出的**真实五表 + 演示数据** | 容器起来即可登录演示（zhaoliu / teacher_wang / admin，密码 123456） |
| **后端 Dockerfile** | 单阶段或仅 COPY jar | **多阶段源码构建** | 仓库里没有预构建 jar，且课程第 07 课要求多阶段；顺带层缓存优化 |
| **时区** | `TZ: Asia/Shanghai`（仅 MySQL） | MySQL + **JVM 镜像也装 tzdata 并 TZ** | 只设 MySQL 不够：`LocalDateTime` 是 JVM 时区格式化的，alpine 默认 UTC 会让接口时间差 8 小时 |
| **Maven 源** | 直连 Central | `--settings` 指向**阿里云公共仓库** | 实测容器内直连 Central 下载速度 **3~7 kB/s**，`go-offline` 跑到第 7 分钟还卡在前几十个 pom 上，构建根本完不成。换源后 30~157 kB/s |
| **Node 版本** | `node:20` | **`node:22-alpine`** | `motion-v → @vueuse/core@15` 声明 `engines.node >= 22`，本机开发也是 v22。用 20 构建会刷一屏 `EBADENGINE` 警告——虽然侥幸能过，但工具链不该和开发机不一致 |

**最有价值的一条**：`proxy_pass` 斜杠与后端 context-path 的配合。课程示例注释说"带斜杠会去掉 /api/"，那是对的——但**前提是后端没有 /api 前缀**。本项目有，所以必须去掉斜杠。两处配置是一对，改一处就要改另一处。

---

## 4. 关键决策

| 决策 | 理由 |
|---|---|
| **init.sql 全量导出而非手写 DDL** | 手写 DDL 容易与真实库漂移（索引、默认值、注释都会漏）；mysqldump 是唯一真相源。文件头写了重新导出命令 |
| **后端等 `service_healthy` 而非 `service_started`** | MySQL 进程起来 ≠ 能接受连接。Spring Boot 启动时 HikariCP 立即建连，库没就绪会直接启动失败。`depends_on` 本身只管进程顺序，必须配 healthcheck |
| ~~前端只依赖 `service_started`~~ **→ 改为 `service_healthy`** | **实测推翻**：`service_started` 只表示容器进程起来了，JVM 还要 ~6 秒才监听 8080。这期间前端已启动、页面能打开，但任何 `/api` 请求都被 Nginx 反代成 **502**（第一次验证时真的撞上了）。给后端加 `nc -z 127.0.0.1 8080` 健康检查后，`up` 完成立刻打请求就是 200 |
| **后端健康检查探端口而非 HTTP** | 项目没引 actuator，没有现成的 `/health`。内嵌 Tomcat「端口监听」与「上下文就绪」几乎同时发生，用 busybox 自带的 `nc` 探通即可，不额外加依赖 |
| **Maven 用 `--mount=type=cache` 挂 `.m2`** | `go-offline` 拉的是整套插件图（上千个文件），层缓存一旦失效就全量重下。挂成 BuildKit 缓存后，改 pom 也不用重下已缓存的 jar；npm 同理挂 `/root/.npm` |
| **Wagon 重试次数调到 5** | 镜像源偶发返回**截断的响应体**（实测：`expected 133,588, received 116,598`），Maven 默认不重试，一次抖动就让整次构建失败 |
| **健康检查用 `mysqladmin ping`** | 比 `mysql -e "SELECT 1"` 轻，且能验证账号可用（`-uctts -pctts123`） |
| **JVM 镜像装 tzdata 后同层删除** | 与时区文件拷贝合并成一个 RUN，最终层不保留 tzdata 包（镜像瘦身"三板斧"之一） |
| **非 root 运行（appuser）** | 课程第 07 课安全加固项；`chown` 放同一层 |
| **`exec java` 作入口** | `sh -c` 让 `$JAVA_OPTS` 能展开，加 `exec` 让 java 成 1 号进程，能正确收到 `docker stop` 的 SIGTERM（否则要等 10 秒超时才 kill） |

---

## 5. 执行步骤

### 5.1 装 Docker Desktop（✅ 2026-11-29 已完成：Server 29.9.3 / Compose v5.7.1）

Windows 前置条件：

1. 开启硬件虚拟化（BIOS/系统信息里"虚拟化"为已启用）
2. 启用 WSL2：管理员 PowerShell 执行 `wsl --install`（已装过可 `wsl --update`）
3. 安装 Docker Desktop：https://www.docker.com/products/docker-desktop/
4. 首次启动后，在 Settings → General 勾选 *Use the WSL 2 based engine*
5. 验证：

```bash
docker version          # 能看到 Server 段
docker compose version  # v2.x
```

> 国内网络拉镜像慢时，在 Docker Desktop → Settings → Docker Engine 里配 registry-mirrors。

### 5.2 构建并启动

```bash
cd /d/Code/CTTS/ctts

# 0. 先停掉本地开发的后端（8080 冲突）
#    如果你开着 mvn spring-boot:run，先 Ctrl+C

# 1. 校验编排文件（不启动，只解析）
docker compose config

# 2. 构建镜像并启动（首次会下载 maven/node/mysql 基础镜像，约 10~20 分钟）
docker compose up -d --build

# 3. 看状态：mysql 应是 healthy，其余 running
docker compose ps
```

### 5.3 验证四件事

```bash
# ① 数据库初始化成功（应有 5 张表 + 13 个用户）
docker compose exec mysql mysql -uctts -pctts123 -D ctts \
  -e "SHOW TABLES; SELECT COUNT(*) FROM sys_user;"

# ② 后端直连（走容器端口映射）
curl -X POST http://localhost:8080/api/users/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"123456"}'

# ③ 前端页面
curl -I http://localhost:8081/

# ④ 前端反代（关键：证明 /api 前缀没被剥掉）
curl -X POST http://localhost:8081/api/users/login \
  -H "Content-Type: application/json" \
  -d '{"username":"zhaoliu","password":"123456"}'
```

浏览器打开 **http://localhost:8081**，三个账号各登录一次，走一遍主流程。

### 5.4 常用命令

```bash
docker compose logs -f backend     # 跟后端日志
docker compose restart backend     # 改了配置/环境变量后
docker compose up -d --build       # 改了代码后（会重建镜像）
docker compose down                # 停止，保留数据卷
docker compose down -v             # 停止并删数据卷（下次启动重新执行 init.sql）
docker compose exec backend sh     # 进容器（alpine 的 sh，不是 bash）
```

---

## 6. 实测记录（2026-11-29 首次跑通）

环境：Windows + Docker Desktop（WSL2 后端），Server 29.9.3 / Compose v5.7.1，linux/overlayfs，16 核 / 8 GB。

### 6.1 构建

| 项 | 结果 |
|---|---|
| 首次成功构建 | **4 分 02 秒**（基础镜像已在本地；换源前直连 Central 跑了 7 分 40 秒仍未过半，被中止） |
| 前端单独重建 | 33 秒（`npm ci` 5s + `vite build` 4.5s，依赖走 BuildKit 缓存） |
| `ctts-backend:v1` | **423 MB**（多阶段：编译层 `maven:3.8-openjdk-17` 不进最终镜像） |
| `ctts-frontend:v1` | **103 MB**（`nginx:alpine` ≈ 50 MB + dist 静态产物） |
| 最终镜像里有什么 | 后端只有 JRE + 一个 jar（非 root 的 `appuser` 运行）；前端只有 nginx + 静态文件，**没有 node_modules** |

### 6.2 启动

```
mysql     Up (healthy)   3306/tcp（不对外映射）
backend   Waiting → Healthy → 启动     0.0.0.0:8080->8080
frontend  等 backend healthy 后启动    0.0.0.0:8081->80
```

后端日志：`Started CttsApplication in 5.669 seconds`，`Tomcat started on port 8080 (http) with context path '/api'`，时间戳 `+08:00`（时区正确）。

### 6.3 四步验证

| 验证 | 命令 | 结果 |
|---|---|---|
| ① 容器状态 | `docker compose ps` | mysql **healthy**，backend / frontend **Up** |
| ② 数据库初始化 | `SHOW TABLES; SELECT COUNT(*) FROM sys_user;` | **6 张表**；13 用户 / 30 项目 / 89 任务（与本地开发库一致） |
| ③ 后端直连 | `curl -X POST localhost:8080/api/users/login` | 200，`admin` 返回 role=3 与 JWT |
| ④ 前端反代 | `curl -X POST localhost:8081/api/users/login` | 200，`zhaoliu` 返回 role=1（**证明 `/api` 前缀没被剥掉**） |

补充验证：

| 项 | 结果 |
|---|---|
| 静态首页 / history 回退 | `/` 200（487 B）、`/reviews` 200（深链接没 404） |
| 浏览器跑真实 SPA | 教师登录 → 工作台 → 统计页（无 NaN）→ 评审工作台（「待评审 0 / 已评审 1 / 全部 1」，切「全部」显示学生姓名**赵六**），**控制台零错误** |
| 数据卷持久性 | `docker compose down` 后 `up`：数据仍在（13/89），init.sql **没有重跑**（只在数据目录为空时执行） |
| 运行时占用 | frontend 15 MB / backend 302 MB / mysql 364 MB |

### 6.4 四个卡点与处理（都是实测撞出来的）

| 卡点 | 现象 | 处理 |
|---|---|---|
| **Maven Central 太慢** | `go-offline` 下载 3~7 kB/s，7 分 40 秒仍卡在前几十个 pom，构建不可能完成 | 加 `backend/settings.xml` 指向阿里云公共仓库，`mirrorOf` 只代理 `central`（写 `*` 会劫持 pom 里的自定义仓库）。速度提升近 20 倍 |
| **镜像源响应截断** | `Premature end of Content-Length delimited message body (expected 133,588; received 116,598)`，构建直接失败 | `-Dmaven.wagon.http.retryHandler.count=5` + `ttlSeconds=120`；npm 侧加 `--fetch-retries=5` |
| **Node 版本不一致** | `npm warn EBADENGINE  package: '@vueuse/shared@15.1.0' required: { node: '>=22' } current: v20` | 基础镜像 `node:20-alpine` → **`node:22-alpine`**（与开发机 v22.22.2 对齐），重建后警告归零 |
| **开屏 502** | `down` 后 `up`，容器都显示 Up，但立刻请求 `/api` 拿到 **502** | `service_started` 只保证进程启动，JVM 还要 ~6 秒监听端口。给后端加 `nc -z 127.0.0.1 8080` 健康检查，前端改等 `service_healthy`；复测 `up` 完成立即请求即 200 |

> 这四个坑的共同点：**前三个都不会报"配置错"，只是慢或者抖；第四个不报错，只是第一下请求失败。** 光看 `docker compose ps` 全绿会以为没事，必须真的打一次接口。

---

## 7. 排障表

| 现象 | 原因 | 处理 |
|---|---|---|
| `bind: address already in use`（8080/8081） | 本地开发进程或 Steam++ 占端口 | 停本地后端；`netstat -ano \| grep :8081` 找占用者 |
| backend 反复重启，日志 `Communications link failure` | MySQL 未就绪或密码/库名不对 | 先 `docker compose ps` 看 mysql 是否 healthy；再核对环境变量 |
| 前端页面能开，接口全 404 | `proxy_pass` 带了末尾斜杠（剥掉了 `/api`） | 去掉斜杠：`proxy_pass http://backend:8080;` |
| 接口时间比实际早 8 小时 | JVM 时区是 UTC | 镜像已装 tzdata 并设 `TZ=Asia/Shanghai`；自建镜像时别漏 |
| 改了 init.sql 不生效 | 数据卷非空，初始化脚本**只执行一次** | `docker compose down -v` 后重新 up（会清数据） |
| `docker compose ps` 里 mysql 一直 starting | 首次初始化数据量大或磁盘慢 | 等 `start_period`（40s）；看 `docker compose logs mysql` |
| Windows 上构建特别慢 | 构建上下文过大 / 镜像未走镜像加速 | 确认 `.dockerignore` 生效；配 registry-mirrors |

---

## 8. 安全与生产提示

当前配置是**教学/演示级**，直接上公网前必须改：

1. **密码明文在 compose 里**：生产用 `.env` + `env_file`，或 Docker Secret / K8s Secret
2. **JWT 密钥在 `application.yaml` 默认值里**：生产改为环境变量 `${JWT_SECRET:...}` 注入唯一值
3. **MySQL root 密码 `123456`**：仅限本地；生产随机强密码，且应用用最小权限账号（本项目已用 `ctts` 账号而非 root）
4. **镜像 tag 用 `v1`**：生产建议不可变 tag（`v1.2.0` 或 git commit hash），避免"同一 tag 不同内容"

---

## 9. 项目收尾与后续演进

本项目在 v1.3 完成 Docker 化后**收尾**：后端 v1.1、前端 P0～P5、三容器部署全部实跑通过，126 条测试全绿。以下不是待办，而是"如果继续做会往哪走"的映射，留档备查。

Compose 解决了单机多容器编排；再往下是 K8s：Deployment 管副本、Service 管发现、Ingress 管入口、
ConfigMap/Secret 管配置、PV/PVC 管存储。映射关系：

| Compose | K8s |
|---|---|
| `services` | Deployment + Service |
| `ports` | Service（ClusterIP/NodePort）+ Ingress |
| `environment` | ConfigMap + Secret |
| `volumes`（具名卷） | PVC + StorageClass |
| `healthcheck` | `livenessProbe` / `readinessProbe` |
| `depends_on: service_healthy` | `initContainer` 等待 / 探针 + 重试 |

**若继续演进，优先级建议：**

1. **CI（GitHub Actions / Gitee Go）**——把 `mvn test` + `npm run build` + 镜像构建串成流水线，是当前最缺的一环；本地每次手敲 `docker compose up --build` 不可持续
2. **密钥外置**——见第 8 节第 1、2 条，这是唯一还在的 P0 级安全项（课程作业已评估接受）
3. **前端 e2e 自动化**——三角色主流程目前靠手工点，P4/P5 曾用 Playwright 临时脚本验过拖拽与四态，但没有沉淀成可回归的用例
4. **K8s 化**——单机课程作业不需要；真要多副本时按上表映射即可

**收尾时确认过的三件事**（都可重放）：

```bash
docker compose down            # 停容器
docker compose up -d           # 再起：数据仍在，init.sql 不重跑（卷 ctts-mysql-data 生效）
docker compose down -v         # 彻底清库（改了 deploy/init.sql 后必须做这个才会重新导入）
```
